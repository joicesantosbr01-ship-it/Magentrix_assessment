using System.Net;
using System.Net.Http.Json;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Services;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Regression tests for search, urgency order, sprint rules, burndown, Undo and seed data.</summary>
public class DomainRegressionTests : ApiTestBase
{
    private Task<HttpResponseMessage> StartAsync(int sprintId, object? body = null) =>
        Client.PostAsJsonAsync($"/api/sprints/{sprintId}/start", body ?? new { }, ApiFactory.Json);

    private Task<HttpResponseMessage> CompleteAsync(int sprintId) =>
        Client.PostAsJsonAsync($"/api/sprints/{sprintId}/complete", new { }, ApiFactory.Json);

    private async Task<SprintResponse> SprintAsync(int id) =>
        (await Client.GetFromJsonAsync<List<SprintResponse>>($"/api/projects/{ProjectKey}/sprints", ApiFactory.Json))!
            .Single(s => s.Id == id);

    private async Task<List<string>> TitlesAsync(string query = "") =>
        (await Client.ListAsync(query)).Items.Select(t => t.Title).ToList();

    private async Task<TicketResponse> PatchAsync(int id, object body)
    {
        var response = await Client.PatchTicketAsync(id, body);
        response.EnsureSuccessStatusCode();
        return (await ReadAsync<TicketResponse>(response))!;
    }

    private async Task<List<ActivityItem>> ActivityAsync(int id) =>
        (await Client.GetFromJsonAsync<List<ActivityItem>>($"/api/tickets/{id}/activity", ApiFactory.Json))!;

    /// <summary>A completed sprint holding one resolved ticket, which is returned at its current version.</summary>
    private async Task<(SprintResponse Sprint, TicketResponse Done)> CompletedSprintWithDoneTicketAsync()
    {
        var sprint = await Client.CreateSprintAsync();
        var ticket = await Client.CreateAsync(TicketApi.NewTicket(sprintId: sprint.Id));
        (await StartAsync(sprint.Id)).EnsureSuccessStatusCode();
        await PatchAsync(ticket.Id, new { status = "Resolved", version = ticket.Version });
        (await CompleteAsync(sprint.Id)).EnsureSuccessStatusCode();
        return (sprint, await Client.GetTicketAsync(ticket.Id));
    }

    // ---------------------------------------------------------------- search

    [Theory]
    [InlineData("ÉCOLE")]
    [InlineData("école")]
    [InlineData("ümlaut")]
    [InlineData("Émile")]
    [InlineData("émile")]
    [InlineData("ÄRGER")]
    [InlineData("äöü")]
    public async Task Search_ignores_case_for_non_ascii_letters(string term)
    {
        await Client.CreateAsync(TicketApi.NewTicket(
            title: "Ümlaut ÉCOLE Straße", description: "Unicode ÄÖÜ test", customerName: "Émile Ärger"));
        await Client.CreateAsync(TicketApi.NewTicket(title: "Something else"));

        Assert.Equal(["Ümlaut ÉCOLE Straße"], await TitlesAsync($"?search={Uri.EscapeDataString(term)}"));
    }

    // ---------------------------------------------------------------- urgency order

    [Fact]
    public async Task Active_work_sorts_before_resolved_and_closed_tickets()
    {
        var closedHigh = await Client.CreateAsync(TicketApi.NewTicket(title: "closed high", priority: "High"));
        var workingLow = await Client.CreateAsync(TicketApi.NewTicket(title: "in progress low", priority: "Low"));
        await PatchAsync(closedHigh.Id, new { status = "Closed", version = closedHigh.Version });
        await PatchAsync(workingLow.Id, new { status = "InProgress", version = workingLow.Version });

        Assert.Equal(["in progress low", "closed high"], await TitlesAsync());
    }

    [Fact]
    public async Task Within_a_bucket_the_earliest_response_target_comes_first()
    {
        await Client.CreateAsync(TicketApi.NewTicket(title: "due first", priority: "High"));
        Factory.Clock.Advance(TimeSpan.FromMinutes(10));
        await Client.CreateAsync(TicketApi.NewTicket(title: "due later", priority: "High"));

        Assert.Equal(["due first", "due later"], await TitlesAsync());

        // Both overdue now: the one overdue longest is listed first.
        Factory.Clock.Advance(TimeSpan.FromHours(5));
        Assert.Equal(["due first", "due later"], await TitlesAsync());
    }

    // ---------------------------------------------------------------- completed sprints

    [Fact]
    public async Task Done_ticket_cannot_leave_a_completed_sprint()
    {
        var (sprint, done) = await CompletedSprintWithDoneTicketAsync();
        var other = await Client.CreateSprintAsync();

        var toBacklog = await Client.PatchTicketAsync(done.Id, new { sprintId = 0, version = done.Version });
        var toOther = await Client.PatchTicketAsync(done.Id, new { sprintId = other.Id, version = done.Version });

        Assert.Equal(HttpStatusCode.Conflict, toBacklog.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, toOther.StatusCode);
        var after = await SprintAsync(sprint.Id);
        Assert.Equal((1, 1), (after.Total, after.Done));
        Assert.Equal(sprint.Id, (await Client.GetTicketAsync(done.Id)).SprintId);
    }

    [Fact]
    public async Task Done_ticket_in_a_completed_sprint_can_still_be_closed()
    {
        var (sprint, done) = await CompletedSprintWithDoneTicketAsync();

        var closed = await PatchAsync(done.Id, new { status = "Closed", version = done.Version });

        Assert.Equal(sprint.Id, closed.SprintId);
    }

    [Fact]
    public async Task Reopening_a_ticket_of_a_completed_sprint_returns_it_to_the_backlog()
    {
        var (sprint, done) = await CompletedSprintWithDoneTicketAsync();

        var reopened = await PatchAsync(done.Id, new { status = "Open", version = done.Version });

        Assert.Null(reopened.SprintId);
        Assert.Contains(reopened.Id, (await Client.ListAsync($"?sprint=none")).Items.Select(t => t.Id));
        var move = (await ActivityAsync(done.Id)).Last(i => i.Field == TicketFields.Sprint);
        Assert.Equal((sprint.Name, SprintService.Backlog), (move.From, move.To));
        // What is left in the completed sprint is still all done.
        var after = await SprintAsync(sprint.Id);
        Assert.Equal(after.Total, after.Done);
    }

    [Fact]
    public async Task Reopened_ticket_can_go_straight_to_a_planned_sprint()
    {
        var (_, done) = await CompletedSprintWithDoneTicketAsync();
        var next = await Client.CreateSprintAsync();

        var reopened = await PatchAsync(done.Id, new { status = "InProgress", sprintId = next.Id, version = done.Version });

        Assert.Equal(next.Id, reopened.SprintId);
    }

    // ---------------------------------------------------------------- sprint dates and names

    [Fact]
    public async Task Far_off_dates_and_overlong_sprints_are_400_not_500()
    {
        var farStart = await Client.PostAsJsonAsync($"/api/projects/{ProjectKey}/sprints",
            new { startDate = "9999-12-25" }, ApiFactory.Json);
        var tooLong = await Client.PostAsJsonAsync($"/api/projects/{ProjectKey}/sprints",
            new { startDate = "2026-12-07", endDate = "2027-06-01" }, ApiFactory.Json);

        var sprint = await Client.CreateSprintAsync();
        await Client.CreateAsync(TicketApi.NewTicket(sprintId: sprint.Id));
        var farEnd = await StartAsync(sprint.Id, new { startDate = "2026-12-01", endDate = "9999-12-31" });
        var farDefaultEnd = await StartAsync(sprint.Id, new { startDate = "9999-12-25" });

        Assert.Equal(HttpStatusCode.BadRequest, farStart.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, farEnd.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, farDefaultEnd.StatusCode);
        Assert.Equal(SprintState.Planned, (await SprintAsync(sprint.Id)).State);
    }

    [Fact]
    public async Task Default_name_does_not_repeat_after_a_sprint_is_deleted()
    {
        var first = await Client.CreateSprintAsync();
        await Client.CreateSprintAsync(); // Sprint 2
        (await Client.DeleteAsync($"/api/sprints/{first.Id}")).EnsureSuccessStatusCode();

        var next = await Client.CreateSprintAsync();

        Assert.Equal("Sprint 3", next.Name);
    }

    [Fact]
    public async Task Planned_sprint_dates_can_be_cleared_but_an_active_sprint_keeps_them()
    {
        var planned = await Client.CreateSprintAsync(new { startDate = "2026-12-07", endDate = "2026-12-21" });
        var cleared = await Client.PatchAsJsonAsync($"/api/sprints/{planned.Id}",
            new { clearStartDate = true, clearEndDate = true }, ApiFactory.Json);

        var active = await Client.CreateSprintAsync();
        await Client.CreateAsync(TicketApi.NewTicket(sprintId: active.Id));
        (await StartAsync(active.Id)).EnsureSuccessStatusCode();
        var refused = await Client.PatchAsJsonAsync($"/api/sprints/{active.Id}", new { clearEndDate = true }, ApiFactory.Json);

        var result = (await ReadAsync<SprintResponse>(cleared))!;
        Assert.Null(result.StartDate);
        Assert.Null(result.EndDate);
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.NotNull((await SprintAsync(active.Id)).EndDate);
    }

    // ---------------------------------------------------------------- burndown

    [Fact]
    public async Task Burndown_of_an_overdue_active_sprint_keeps_updating_on_its_last_day()
    {
        var sprint = await Client.CreateSprintAsync();
        var ticket = await Client.CreateAsync(TicketApi.NewTicket(sprintId: sprint.Id));
        await PatchAsync(ticket.Id, new { storyPoints = 5, version = ticket.Version });
        // The clock starts on 5 Dec 09:00; the sprint runs 5 and 6 Dec and is still active on 8 Dec.
        (await StartAsync(sprint.Id, new { startDate = "2026-12-05", endDate = "2026-12-06" })).EnsureSuccessStatusCode();
        Factory.Clock.Advance(TimeSpan.FromDays(3));
        var current = await Client.GetTicketAsync(ticket.Id);
        await PatchAsync(ticket.Id, new { status = "Resolved", version = current.Version });

        var burndown = (await Client.GetFromJsonAsync<SprintBurndownResponse>($"/api/sprints/{sprint.Id}/burndown", ApiFactory.Json))!;

        Assert.Equal([5, 5, 0], burndown.Days.Select(d => d.RemainingPoints));
    }

    // ---------------------------------------------------------------- Undo of a status move

    [Fact]
    public async Task Taking_a_move_back_at_once_withdraws_the_first_response()
    {
        var ticket = await Client.CreateAsync(TicketApi.NewTicket(priority: "High"));
        Factory.Clock.Advance(TimeSpan.FromHours(5)); // past the 4h target
        var moved = await PatchAsync(ticket.Id, new { status = "InProgress", version = ticket.Version });
        Factory.Clock.Advance(TimeSpan.FromSeconds(5));

        var undone = await PatchAsync(ticket.Id, new { status = "Open", version = moved.Version });

        Assert.Null(undone.FirstResponseAt);
        Assert.True(undone.IsUnreviewed);
        Assert.Equal(ResponseState.Overdue, undone.ResponseState);
        Assert.Equal(moved.Version + 1, undone.Version);
        Assert.Contains(ticket.Id, (await Client.ListAsync("?view=Overdue")).Items.Select(t => t.Id));
        Assert.DoesNotContain(await ActivityAsync(ticket.Id), i => i.Field == TicketFields.Status);
    }

    [Fact]
    public async Task Moving_back_after_a_comment_or_later_keeps_the_response()
    {
        var commented = await Client.CreateAsync(TicketApi.NewTicket(title: "commented"));
        var commentedMoved = await PatchAsync(commented.Id, new { status = "InProgress", version = commented.Version });
        (await Client.PostAsJsonAsync($"/api/tickets/{commented.Id}/comments", new { text = "On it." }, ApiFactory.Json))
            .EnsureSuccessStatusCode();
        var commentedBack = await PatchAsync(commented.Id, new { status = "Open", version = commentedMoved.Version });

        var late = await Client.CreateAsync(TicketApi.NewTicket(title: "late"));
        var lateMoved = await PatchAsync(late.Id, new { status = "InProgress", version = late.Version });
        Factory.Clock.Advance(TicketService.UndoWindow + TimeSpan.FromSeconds(1));
        var lateBack = await PatchAsync(late.Id, new { status = "Open", version = lateMoved.Version });

        Assert.NotNull(commentedBack.FirstResponseAt);
        Assert.NotNull(lateBack.FirstResponseAt);
        Assert.Equal(2, (await ActivityAsync(late.Id)).Count(i => i.Field == TicketFields.Status));
    }

    // ---------------------------------------------------------------- seed data

    [Fact]
    public void Seeded_history_is_consistent()
    {
        using var connection = new SqliteConnection("Data Source=:memory:");
        connection.Open();
        using var db = new SupportDbContext(new DbContextOptionsBuilder<SupportDbContext>().UseSqlite(connection).Options);
        db.Database.EnsureCreated();
        SeedData.EnsureSeeded(db, new FakeTimeProvider(ApiFactory.Start));

        var completed = db.Sprints.Where(s => s.State == SprintState.Completed)
            .Include(s => s.Tickets).ThenInclude(t => t.Events)
            .Include(s => s.Tickets).ThenInclude(t => t.Comments)
            .ToList();
        Assert.NotEmpty(completed);
        foreach (var sprint in completed)
        {
            Assert.NotEmpty(sprint.Tickets);
            Assert.All(sprint.Tickets, t =>
            {
                Assert.True(t.Status is TicketStatus.Resolved or TicketStatus.Closed);
                Assert.True(t.CreatedAt < sprint.CompletedAt, $"{t.Title} was created after its sprint was completed");
                Assert.All(t.Events, e => Assert.True(e.CreatedAt <= sprint.CompletedAt));
                Assert.All(t.Comments, c => Assert.True(c.CreatedAt <= sprint.CompletedAt));

                // Finished inside the sprint, so its burndown starts at the total in every time zone: after the
                // first day's midnight even at UTC-12.
                var firstDone = t.Events
                    .Where(e => e.Field == TicketFields.Status && e.ToValue is nameof(TicketStatus.Resolved) or nameof(TicketStatus.Closed))
                    .Min(e => e.CreatedAt);
                var startUtc = sprint.StartDate!.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
                Assert.True(firstDone > startUtc.AddHours(12), $"{t.Title} was finished before its sprint began");
            });
        }

        var tickets = db.Tickets.Include(t => t.Events).Include(t => t.Comments).ToList();
        Assert.All(tickets.Where(t => t.Comments.Count > 0 && t.Events.Any(e => e.Field == TicketFields.Assignee)), t =>
            Assert.True(t.Events.Where(e => e.Field == TicketFields.Assignee).Min(e => e.CreatedAt) <= t.Comments.Min(c => c.CreatedAt),
                $"{t.Title} was answered before it was assigned"));

        string[] months = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
            "October", "November", "December", " Dec "];
        var text = tickets.SelectMany(t => new[] { t.Title, t.Description })
            .Concat(db.Sprints.Select(s => s.Goal ?? string.Empty)).ToList();
        Assert.DoesNotContain(text, s => months.Any(m => s.Contains(m, StringComparison.Ordinal)));
    }
}
