using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Scenarios from specs/ticket-management.</summary>
public class TicketManagementTests : ApiTestBase
{
    [Fact]
    public async Task Valid_ticket_is_created_as_open_with_location_header()
    {
        var response = await Client.PostAsJsonAsync("/api/tickets",
            TicketApi.NewTicket(priority: "High", assignee: "Dana Lee"), ApiFactory.Json);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var ticket = await ReadAsync<TicketResponse>(response);
        Assert.NotNull(ticket);
        Assert.Equal(TicketStatus.Open, ticket.Status);
        Assert.Equal(TicketPriority.High, ticket.Priority);
        Assert.Equal("Dana Lee", ticket.Assignee);
        Assert.Equal(ApiFactory.Start.UtcDateTime, ticket.CreatedAt);
        Assert.Equal(ticket.CreatedAt, ticket.UpdatedAt);
        Assert.Equal(ticket.CreatedAt.AddHours(4), ticket.ResponseDueAt);
        Assert.Equal(1, ticket.Version);
        Assert.True(ticket.IsUnreviewed);
        Assert.Equal($"/api/tickets/{ticket.Id}", response.Headers.Location?.AbsolutePath);
    }

    [Fact]
    public async Task Dates_are_returned_as_utc_iso_8601()
    {
        var created = await Client.CreateAsync();

        var json = await Client.GetStringAsync($"/api/tickets/{created.Id}");

        using var doc = JsonDocument.Parse(json);
        Assert.Equal("2026-12-05T09:00:00Z", doc.RootElement.GetProperty("createdAt").GetString());
    }

    [Fact]
    public async Task Invalid_ticket_returns_400_with_an_error_for_each_field()
    {
        var response = await Client.PostAsJsonAsync("/api/tickets",
            TicketApi.NewTicket(title: "", customerEmail: "jon@studiomoss"), ApiFactory.Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        var fields = problem!.Errors.Keys.Select(k => k.ToLowerInvariant()).ToList();
        Assert.Contains("title", fields);
        Assert.Contains("customeremail", fields);
    }

    [Theory]
    [InlineData("   ", "title")]
    [InlineData("ab", "title")]
    public async Task Title_must_be_3_to_120_characters_after_trimming(string title, string field)
    {
        var response = await Client.PostAsJsonAsync("/api/tickets", TicketApi.NewTicket(title: title), ApiFactory.Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Contains(problem!.Errors.Keys, k => k.Equals(field, StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Title_longer_than_120_characters_is_rejected()
    {
        var response = await Client.PostAsJsonAsync("/api/tickets",
            TicketApi.NewTicket(title: new string('x', 121)), ApiFactory.Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Unknown_priority_value_is_rejected()
    {
        var response = await Client.PostAsJsonAsync("/api/tickets",
            TicketApi.NewTicket(priority: "Urgent"), ApiFactory.Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Assignee_must_be_a_team_member()
    {
        var response = await Client.PostAsJsonAsync("/api/tickets",
            TicketApi.NewTicket(assignee: "Somebody Else"), ApiFactory.Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Contains("assignee", problem!.Errors.Keys);
    }

    [Fact]
    public async Task Unknown_ticket_returns_404_problem_details()
    {
        var response = await Client.GetAsync("/api/tickets/999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await ReadAsync<ProblemDetails>(response);
        Assert.Equal(404, problem!.Status);
    }

    [Fact]
    public async Task Partial_update_changes_only_the_fields_sent()
    {
        var created = await Client.CreateAsync();
        Factory.Clock.Advance(TimeSpan.FromMinutes(30));

        var response = await Client.PatchTicketAsync(created.Id, new { status = "InProgress", version = created.Version });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var updated = await ReadAsync<TicketResponse>(response);
        Assert.Equal(TicketStatus.InProgress, updated!.Status);
        Assert.Equal(created.Title, updated.Title);
        Assert.Equal(created.Priority, updated.Priority);
        Assert.Equal(created.CreatedAt.AddMinutes(30), updated.UpdatedAt);
        Assert.Equal(created.Version + 1, updated.Version);
    }

    [Fact]
    public async Task Changing_priority_recalculates_the_response_due_time()
    {
        var created = await Client.CreateAsync(TicketApi.NewTicket(priority: "Low"));

        var response = await Client.PatchTicketAsync(created.Id, new { priority = "High", version = 1 });

        var updated = await ReadAsync<TicketResponse>(response);
        Assert.Equal(created.CreatedAt.AddHours(4), updated!.ResponseDueAt);
    }

    [Theory]
    // Answered in time (10h of 24h): a later, stricter priority must not turn it into a miss.
    [InlineData("Medium", "High", 10, true, "Met")]
    // Answered late (5h of 4h): a later, softer priority must not erase the miss.
    [InlineData("High", "Low", 5, true, "Missed")]
    // Unanswered but already past the deadline: lowering the priority must not erase that either.
    [InlineData("High", "Low", 5, false, "Overdue")]
    public async Task Changing_priority_does_not_rewrite_a_settled_response_target(
        string from, string to, int hours, bool answered, string expected)
    {
        var created = await Client.CreateAsync(TicketApi.NewTicket(priority: from));
        Factory.Clock.Advance(TimeSpan.FromHours(hours));
        var version = 1;
        if (answered)
        {
            (await Client.PatchTicketAsync(created.Id, new { status = "InProgress", version })).EnsureSuccessStatusCode();
            version++;
        }

        var response = await Client.PatchTicketAsync(created.Id, new { priority = to, version });

        var updated = await ReadAsync<TicketResponse>(response);
        Assert.Equal(to, updated!.Priority.ToString());
        Assert.Equal(created.ResponseDueAt, updated.ResponseDueAt);
        Assert.Equal(expected, updated.ResponseState.ToString());
    }

    [Fact]
    public async Task Empty_assignee_unassigns_the_ticket()
    {
        var created = await Client.CreateAsync(TicketApi.NewTicket(assignee: "Sam Patel"));

        var response = await Client.PatchTicketAsync(created.Id, new { assignee = "", version = 1 });

        var updated = await ReadAsync<TicketResponse>(response);
        Assert.Null(updated!.Assignee);
    }

    [Fact]
    public async Task Update_with_no_real_change_keeps_the_version()
    {
        var created = await Client.CreateAsync();

        var response = await Client.PatchTicketAsync(created.Id, new { priority = created.Priority.ToString(), version = 1 });

        var updated = await ReadAsync<TicketResponse>(response);
        Assert.Equal(1, updated!.Version);
        Assert.Equal(created.UpdatedAt, updated.UpdatedAt);
    }

    [Fact]
    public async Task Update_applies_the_same_validation_as_create()
    {
        var created = await Client.CreateAsync();

        var response = await Client.PatchTicketAsync(created.Id, new { customerEmail = "not-an-email", version = 1 });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Update_without_version_is_rejected()
    {
        var created = await Client.CreateAsync();

        var response = await Client.PatchTicketAsync(created.Id, new { status = "Resolved" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Update_of_unknown_ticket_returns_404()
    {
        var response = await Client.PatchTicketAsync(999, new { status = "Resolved", version = 1 });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Stale_update_is_rejected_with_409_and_leaves_the_ticket_unchanged()
    {
        var created = await Client.CreateAsync();
        // First manager saves, moving the ticket to version 2.
        (await Client.PatchTicketAsync(created.Id, new { priority = "High", version = 1 })).EnsureSuccessStatusCode();

        // Second manager still has version 1.
        var response = await Client.PatchTicketAsync(created.Id, new { status = "Closed", version = 1 });

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await ReadAsync<ProblemDetails>(response);
        Assert.Equal(409, problem!.Status);
        var current = await Client.GetTicketAsync(created.Id);
        Assert.Equal(TicketStatus.Open, current.Status);
        Assert.Equal(2, current.Version);
    }

    [Fact]
    public async Task Version_is_a_database_concurrency_token()
    {
        var created = await Client.CreateAsync();

        // Two contexts read the same version; the second write must fail even though both passed the version check.
        await Factory.WithDbAsync(async first =>
        {
            var mine = await first.Tickets.SingleAsync(t => t.Id == created.Id);
            await Factory.WithDbAsync(async second =>
            {
                var theirs = await second.Tickets.SingleAsync(t => t.Id == created.Id);
                theirs.Title = "Changed elsewhere";
                theirs.Version++;
                await second.SaveChangesAsync();
            });

            mine.Title = "Changed here";
            mine.Version++;
            await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => first.SaveChangesAsync());
        });
    }

    [Fact]
    public async Task Delete_returns_204_and_removes_comments_and_history()
    {
        var created = await Client.CreateAsync();
        await Factory.WithDbAsync(async db =>
        {
            db.Comments.Add(new Comment { TicketId = created.Id, Author = "Alex Morgan", Text = "Hi", CreatedAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        });

        var response = await Client.DeleteAsync($"/api/tickets/{created.Id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Client.GetAsync($"/api/tickets/{created.Id}")).StatusCode);
        var (comments, events) = await Factory.WithDbAsync(async db =>
            (await db.Comments.CountAsync(), await db.TicketEvents.CountAsync()));
        Assert.Equal(0, comments);
        Assert.Equal(0, events);
    }

    [Fact]
    public async Task Deleting_unknown_ticket_returns_404()
    {
        var response = await Client.DeleteAsync("/api/tickets/999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
