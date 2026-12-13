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

/// <summary>Regression tests for search, urgency order, Undo and seed data.</summary>
public class DomainRegressionTests : ApiTestBase
{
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

    // ---------------------------------------------------------------- Undo of a status move

    [Fact]
    public async Task Taking_a_move_back_at_once_withdraws_the_first_response()
    {
        var ticket = await Client.CreateAsync(TicketApi.NewTicket(priority: "High"));
        Factory.Clock.Advance(TimeSpan.FromHours(5)); // past the 4h target
        var moved = await PatchAsync(ticket.Id, new { status = "InProgress", version = ticket.Version });
        Factory.Clock.Advance(TimeSpan.FromSeconds(5));

        var undone = await PatchAsync(ticket.Id, new { status = "Open", version = moved.Version, undo = true });

        Assert.Null(undone.FirstResponseAt);
        Assert.True(undone.IsUnreviewed);
        Assert.Equal(ResponseState.Overdue, undone.ResponseState);
        Assert.Equal(moved.Version + 1, undone.Version);
        Assert.Contains(ticket.Id, (await Client.ListAsync("?view=Overdue")).Items.Select(t => t.Id));
        Assert.DoesNotContain(await ActivityAsync(ticket.Id), i => i.Field == TicketFields.Status);
    }

    [Fact]
    public async Task Moving_a_ticket_back_without_asking_for_an_undo_is_recorded_like_any_change()
    {
        var ticket = await Client.CreateAsync();
        var moved = await PatchAsync(ticket.Id, new { status = "InProgress", version = ticket.Version });
        Factory.Clock.Advance(TimeSpan.FromSeconds(5));

        var back = await PatchAsync(ticket.Id, new { status = "Open", version = moved.Version });

        Assert.NotNull(back.FirstResponseAt);
        Assert.Equal(2, (await ActivityAsync(ticket.Id)).Count(i => i.Field == TicketFields.Status));
    }

    [Fact]
    public async Task Moving_back_after_a_comment_or_later_keeps_the_response()
    {
        var commented = await Client.CreateAsync(TicketApi.NewTicket(title: "commented"));
        var commentedMoved = await PatchAsync(commented.Id, new { status = "InProgress", version = commented.Version });
        (await Client.PostAsJsonAsync($"/api/tickets/{commented.Id}/comments", new { text = "On it." }, ApiFactory.Json))
            .EnsureSuccessStatusCode();
        var commentedBack = await PatchAsync(commented.Id, new { status = "Open", version = commentedMoved.Version, undo = true });

        var late = await Client.CreateAsync(TicketApi.NewTicket(title: "late"));
        var lateMoved = await PatchAsync(late.Id, new { status = "InProgress", version = late.Version });
        Factory.Clock.Advance(TicketService.UndoWindow + TimeSpan.FromSeconds(1));
        var lateBack = await PatchAsync(late.Id, new { status = "Open", version = lateMoved.Version, undo = true });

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

        var tickets = db.Tickets.Include(t => t.Events).Include(t => t.Comments).ToList();
        Assert.All(tickets.Where(t => t.Comments.Count > 0 && t.Events.Any(e => e.Field == TicketFields.Assignee)), t =>
            Assert.True(t.Events.Where(e => e.Field == TicketFields.Assignee).Min(e => e.CreatedAt) <= t.Comments.Min(c => c.CreatedAt),
                $"{t.Title} was answered before it was assigned"));

        string[] months = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
            "October", "November", "December", " Dec "];
        var text = tickets.SelectMany(t => new[] { t.Title, t.Description }).ToList();
        Assert.DoesNotContain(text, s => months.Any(m => s.Contains(m, StringComparison.Ordinal)));
    }
}
