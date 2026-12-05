using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Services;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Scenarios from specs/dashboard-overview, plus the seed data guarantees.</summary>
public class DashboardTests : ApiTestBase
{
    private Task<DashboardSummary?> SummaryAsync() =>
        Client.GetFromJsonAsync<DashboardSummary>($"/api/dashboard/summary?project={ProjectKey}", ApiFactory.Json);

    [Fact]
    public async Task Summary_counts_statuses_and_needs_attention_groups()
    {
        // Seed through the API so the data goes through the real rules.
        var overdue = await Client.CreateAsync(TicketApi.NewTicket(priority: "High"));                       // unreviewed, unassigned
        var assigned = await Client.CreateAsync(TicketApi.NewTicket(priority: "Medium", assignee: "Dana Lee"));
        var resolved = await Client.CreateAsync(TicketApi.NewTicket(priority: "Low", assignee: "Sam Patel"));
        await Client.PatchTicketAsync(resolved.Id, new { status = "Resolved", version = 1 });
        var inProgress = await Client.CreateAsync(TicketApi.NewTicket(priority: "High"));
        await Client.PatchTicketAsync(inProgress.Id, new { status = "InProgress", version = 1 });
        Factory.Clock.Advance(TimeSpan.FromHours(5)); // the first High ticket is now past its 4h target

        var summary = await SummaryAsync();

        Assert.NotNull(summary);
        Assert.Equal(new StatusCounts(Open: 2, InProgress: 1, Resolved: 1, Closed: 0), summary.ByStatus);
        Assert.Equal(4, summary.Total);
        Assert.Equal(2, summary.Unreviewed);      // both Open tickets: being created with an assignee is not a review
        Assert.Equal(1, summary.Overdue);
        Assert.Equal(2, summary.HighOpen);
        Assert.Equal(2, summary.UnassignedOpen);
        _ = (overdue, assigned);
    }

    [Fact]
    public async Task Tile_counts_match_the_number_of_tickets_in_the_matching_view()
    {
        await Factory.WithDbAsync(db =>
        {
            SeedData.EnsureSeeded(db, Factory.Clock);
            return Task.CompletedTask;
        });

        var summary = (await SummaryAsync())!;

        Assert.Equal(summary.Unreviewed, (await Client.ListAsync("?view=Unreviewed")).TotalCount);
        Assert.Equal(summary.Overdue, (await Client.ListAsync("?view=Overdue")).TotalCount);
        Assert.Equal(summary.HighOpen, (await Client.ListAsync("?view=High")).TotalCount);
        Assert.Equal(summary.UnassignedOpen, (await Client.ListAsync("?view=Unassigned")).TotalCount);
    }

    [Fact]
    public async Task Workload_lists_everyone_ordered_by_active_count_with_high_counts()
    {
        foreach (var priority in new[] { "High", "High", "Medium", "Low", "Medium" })
        {
            await Client.CreateAsync(TicketApi.NewTicket(priority: priority, assignee: "Dana Lee"));
        }
        await Client.CreateAsync(TicketApi.NewTicket(priority: "High", assignee: "Sam Patel"));
        var closed = await Client.CreateAsync(TicketApi.NewTicket(priority: "High", assignee: "Sam Patel"));
        await Client.PatchTicketAsync(closed.Id, new { status = "Closed", version = 1 });
        await Client.CreateAsync(TicketApi.NewTicket(priority: "Low"));
        await Client.CreateAsync(TicketApi.NewTicket(priority: "Low"));

        var workload = (await SummaryAsync())!.Workload;

        Assert.Equal(
            [
                new WorkloadEntry("Dana Lee", 5, 2),
                new WorkloadEntry(null, 2, 0),
                new WorkloadEntry("Sam Patel", 1, 1),
                new WorkloadEntry("Alex Morgan", 0, 0),
            ],
            workload);
    }

    [Fact]
    public async Task Counts_follow_an_inline_status_change()
    {
        var ticket = await Client.CreateAsync();
        var before = (await SummaryAsync())!;

        await Client.PatchTicketAsync(ticket.Id, new { status = "Resolved", version = 1 });

        var after = (await SummaryAsync())!;
        Assert.Equal(before.ByStatus.Open - 1, after.ByStatus.Open);
        Assert.Equal(before.ByStatus.Resolved + 1, after.ByStatus.Resolved);
    }

    [Fact]
    public async Task Team_endpoint_lists_assignable_people()
    {
        var team = await Client.GetFromJsonAsync<List<string>>("/api/team");

        Assert.Equal(["Alex Morgan", "Dana Lee", "Sam Patel"], team);
    }
}

public class SeedDataTests
{
    private static SupportDbContext NewDatabase()
    {
        var options = new DbContextOptionsBuilder<SupportDbContext>()
            .UseSqlite("Data Source=:memory:;Foreign Keys=True")
            .Options;
        var db = new SupportDbContext(options);
        db.Database.OpenConnection();
        db.Database.EnsureCreated();
        return db;
    }

    [Fact]
    public void Seeding_twice_does_not_duplicate_data()
    {
        using var db = NewDatabase();
        var clock = new FakeTimeProvider(ApiFactory.Start);

        SeedData.EnsureSeeded(db, clock);
        var first = db.Tickets.Count();
        SeedData.EnsureSeeded(db, clock);

        Assert.InRange(first, 50, 70);
        Assert.Equal(first, db.Tickets.Count());
    }

    [Fact]
    public void Seed_data_has_an_example_of_every_dashboard_state()
    {
        using var db = NewDatabase();
        var clock = new FakeTimeProvider(ApiFactory.Start);
        SeedData.EnsureSeeded(db, clock);
        var now = clock.GetUtcNow().UtcDateTime;

        var states = db.Tickets.AsEnumerable().Select(t => ResponseTargets.Evaluate(t, now).State).ToHashSet();

        Assert.Superset(new HashSet<ResponseState> { ResponseState.Overdue, ResponseState.DueSoon, ResponseState.OnTrack, ResponseState.Met }, states);
        Assert.True(TicketQueries.InView(db.Tickets, TicketView.Unreviewed, now).Count() >= 5);
        Assert.All(Enum.GetValues<TicketStatus>(), s => Assert.Contains(db.Tickets, t => t.Status == s));
    }

    [Fact]
    public void Seed_data_has_three_projects_with_sprints_in_every_state()
    {
        using var db = NewDatabase();
        SeedData.EnsureSeeded(db, new FakeTimeProvider(ApiFactory.Start));

        var projects = db.Projects.Include(p => p.Sprints).ThenInclude(s => s.Tickets).Include(p => p.Tickets).ToList();

        Assert.Equal(["ACCT", "BILL", "TECH"], projects.Select(p => p.Key).Order());
        Assert.All(projects, p => Assert.NotEmpty(p.Tickets));
        Assert.All(projects, p => Assert.Contains(p.Tickets, t => t.SprintId == null));
        Assert.All(projects, p => Assert.True(p.Sprints.Count(s => s.State == SprintState.Active) <= 1));

        var sprints = projects.SelectMany(p => p.Sprints).ToList();
        Assert.All(Enum.GetValues<SprintState>(), state => Assert.Contains(sprints, s => s.State == state));
        Assert.All(sprints, s => Assert.NotEmpty(s.Tickets));
        Assert.All(sprints, s => Assert.All(s.Tickets, t => Assert.Equal(s.ProjectId, t.ProjectId)));
        Assert.All(sprints.Where(s => s.State == SprintState.Completed),
            s => Assert.All(s.Tickets, t => Assert.True(t.Status is TicketStatus.Resolved or TicketStatus.Closed)));

        // One project has no running sprint, so the empty board and the Start flow can be seen on first run.
        Assert.Contains(projects, p => p.Sprints.All(s => s.State == SprintState.Planned));
    }

    [Fact]
    public void Seeded_history_is_consistent_with_each_ticket()
    {
        using var db = NewDatabase();
        SeedData.EnsureSeeded(db, new FakeTimeProvider(ApiFactory.Start));
        var now = ApiFactory.Start.UtcDateTime;

        foreach (var ticket in db.Tickets.Include(t => t.Comments).Include(t => t.Events).AsEnumerable())
        {
            var times = ticket.Events.Select(e => e.CreatedAt).Concat(ticket.Comments.Select(c => c.CreatedAt)).ToList();
            Assert.All(times, at => Assert.InRange(at, ticket.CreatedAt, now));
            Assert.Equal(times.Max(), ticket.UpdatedAt);
            Assert.True(ResponseTargets.IsActive(ticket.Status) || ticket.FirstResponseAt is not null,
                $"Ticket {ticket.Id} is {ticket.Status} without a first response.");
            Assert.All(ticket.Comments, c => Assert.True(Team.IsMember(c.Author)));
        }
    }
}
