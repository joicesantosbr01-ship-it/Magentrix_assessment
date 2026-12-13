using System.Net;
using System.Net.Http.Json;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Services;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Scenarios from specs/ticket-comments and specs/ticket-activity.</summary>
public class CommentsAndActivityTests : ApiTestBase
{
    private Task<HttpResponseMessage> PostCommentAsync(int ticketId, string text) =>
        Client.PostAsJsonAsync($"/api/tickets/{ticketId}/comments", new { text }, ApiFactory.Json);

    private async Task<List<ActivityItem>> ActivityAsync(int ticketId) =>
        (await Client.GetFromJsonAsync<List<ActivityItem>>($"/api/tickets/{ticketId}/activity", ApiFactory.Json))!;

    [Fact]
    public async Task A_new_comment_can_be_read_back_from_its_location_header()
    {
        var ticket = await Client.CreateAsync();

        var response = await PostCommentAsync(ticket.Id, "First note.");
        var comment = (await ReadAsync<CommentResponse>(response))!;

        Assert.EndsWith($"/api/tickets/{ticket.Id}/comments/{comment.Id}", response.Headers.Location!.AbsolutePath);
        var fetched = await Client.GetFromJsonAsync<CommentResponse>(response.Headers.Location, ApiFactory.Json);
        Assert.Equal("First note.", fetched!.Text);
        Assert.Equal(HttpStatusCode.NotFound, (await Client.GetAsync($"/api/tickets/{ticket.Id}/comments/9999")).StatusCode);
    }

    [Fact]
    public async Task Comment_is_added_with_author_and_timestamp()
    {
        var ticket = await Client.CreateAsync();
        Factory.Clock.Advance(TimeSpan.FromMinutes(5));

        var response = await PostCommentAsync(ticket.Id, "  Looking into this now.  ");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var comment = await ReadAsync<CommentResponse>(response);
        Assert.Equal("Looking into this now.", comment!.Text);
        Assert.Equal("Alex Morgan", comment.Author);
        Assert.Equal(ApiFactory.Start.UtcDateTime.AddMinutes(5), comment.CreatedAt);
    }

    [Fact]
    public async Task Comment_updates_the_ticket_and_counts_as_first_response()
    {
        var ticket = await Client.CreateAsync();
        Factory.Clock.Advance(TimeSpan.FromHours(2));

        await PostCommentAsync(ticket.Id, "On it");

        var updated = await Client.GetTicketAsync(ticket.Id);
        Assert.Equal(ticket.CreatedAt.AddHours(2), updated.UpdatedAt);
        Assert.Equal(ticket.CreatedAt.AddHours(2), updated.FirstResponseAt);
        Assert.False(updated.IsUnreviewed);
        Assert.Equal(ResponseState.Met, updated.ResponseState);
        Assert.Equal(ticket.Version, updated.Version);
    }

    [Theory]
    [InlineData("")]
    [InlineData("     ")]
    public async Task Empty_comment_is_rejected(string text)
    {
        var ticket = await Client.CreateAsync();

        var response = await PostCommentAsync(ticket.Id, text);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Comment_over_2000_characters_is_rejected()
    {
        var ticket = await Client.CreateAsync();

        var response = await PostCommentAsync(ticket.Id, new string('a', 2001));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Comment_on_unknown_ticket_returns_404()
    {
        var response = await PostCommentAsync(999, "Hello");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Comments_are_listed_oldest_first()
    {
        var ticket = await Client.CreateAsync();
        foreach (var text in new[] { "first", "second", "third" })
        {
            Factory.Clock.Advance(TimeSpan.FromMinutes(1));
            await PostCommentAsync(ticket.Id, text);
        }

        var comments = await Client.GetFromJsonAsync<List<CommentResponse>>($"/api/tickets/{ticket.Id}/comments", ApiFactory.Json);

        Assert.Equal(["first", "second", "third"], comments!.Select(c => c.Text));
    }

    [Fact]
    public async Task Comment_text_is_stored_exactly_as_written()
    {
        var ticket = await Client.CreateAsync();
        const string text = "<script>alert('x')</script>\nsecond line";

        await PostCommentAsync(ticket.Id, text);

        var comments = await Client.GetFromJsonAsync<List<CommentResponse>>($"/api/tickets/{ticket.Id}/comments", ApiFactory.Json);
        Assert.Equal(text, comments!.Single().Text);
    }

    [Fact]
    public async Task Status_change_is_recorded_with_user_and_time()
    {
        var ticket = await Client.CreateAsync();
        Factory.Clock.Advance(TimeSpan.FromMinutes(10));

        await Client.PatchTicketAsync(ticket.Id, new { status = "InProgress", version = 1 });

        var change = (await ActivityAsync(ticket.Id)).Last();
        Assert.Equal(ActivityKinds.Change, change.Kind);
        Assert.Equal("status", change.Field);
        Assert.Equal("Open", change.From);
        Assert.Equal("InProgress", change.To);
        Assert.Equal("Alex Morgan", change.Author);
        Assert.Equal(ticket.CreatedAt.AddMinutes(10), change.CreatedAt);
    }

    [Fact]
    public async Task No_event_is_recorded_for_unchanged_values()
    {
        var ticket = await Client.CreateAsync(TicketApi.NewTicket(priority: "Medium"));

        await Client.PatchTicketAsync(ticket.Id, new { priority = "Medium", title = ticket.Title, version = 1 });

        var activity = await ActivityAsync(ticket.Id);
        Assert.Equal("created", Assert.Single(activity).Field);
    }

    [Fact]
    public async Task Every_changed_field_gets_its_own_event()
    {
        var ticket = await Client.CreateAsync();

        await Client.PatchTicketAsync(ticket.Id, new
        {
            title = "Export broken for all invoices",
            priority = "High",
            assignee = "Dana Lee",
            customerName = "Aisha B.",
            customerEmail = "aisha.b@kindred.app",
            version = 1,
        });

        var fields = (await ActivityAsync(ticket.Id)).Select(a => a.Field).ToList();
        Assert.Equal(["created", "title", "customerName", "customerEmail", "assignee", "priority"], fields);
    }

    [Fact]
    public async Task Description_change_is_recorded_without_the_text()
    {
        var ticket = await Client.CreateAsync();

        await Client.PatchTicketAsync(ticket.Id, new { description = "A much longer, rewritten description.", version = 1 });

        var change = (await ActivityAsync(ticket.Id)).Last();
        Assert.Equal("description", change.Field);
        Assert.Null(change.From);
        Assert.Null(change.To);
    }

    [Fact]
    public async Task Timeline_merges_changes_and_comments_oldest_first()
    {
        var ticket = await Client.CreateAsync();
        Factory.Clock.Advance(TimeSpan.FromMinutes(1));
        await PostCommentAsync(ticket.Id, "Checking logs");
        Factory.Clock.Advance(TimeSpan.FromMinutes(1));
        await Client.PatchTicketAsync(ticket.Id, new { status = "InProgress", version = 1 });

        var activity = await ActivityAsync(ticket.Id);

        Assert.Collection(activity,
            a => Assert.Equal(("change", "created"), (a.Kind, a.Field)),
            a => Assert.Equal(("comment", "Checking logs"), (a.Kind, a.Text)),
            a => Assert.Equal(("change", "status"), (a.Kind, a.Field)));
    }

    [Fact]
    public async Task Timeline_of_unknown_ticket_returns_404()
    {
        var response = await Client.GetAsync("/api/tickets/999/activity");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
