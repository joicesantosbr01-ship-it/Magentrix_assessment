using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Story points on tickets, the point totals of a sprint and the burndown of a started sprint.</summary>
public class StoryPointTests : ApiTestBase
{
    private async Task<TicketResponse> TicketAsync(int? sprintId = null, int? storyPoints = null)
    {
        var response = await Client.PostAsJsonAsync("/api/tickets", new
        {
            title = "Estimated ticket",
            description = "Something to estimate.",
            customerName = "Aisha Bello",
            customerEmail = "aisha@kindred.app",
            priority = "Medium",
            projectKey = ProjectKey,
            sprintId,
            storyPoints,
        }, ApiFactory.Json);
        response.EnsureSuccessStatusCode();
        return (await ReadAsync<TicketResponse>(response))!;
    }

    private async Task<SprintBurndownResponse> BurndownAsync(int sprintId) =>
        (await Client.GetFromJsonAsync<SprintBurndownResponse>($"/api/sprints/{sprintId}/burndown", ApiFactory.Json))!;

    [Fact]
    public async Task Ticket_is_created_with_or_without_an_estimate()
    {
        var estimated = await TicketAsync(storyPoints: 5);
        var plain = await TicketAsync();

        Assert.Equal(5, estimated.StoryPoints);
        Assert.Null(plain.StoryPoints);
    }

    [Fact]
    public async Task Estimate_can_be_set_changed_and_removed_and_each_change_is_recorded()
    {
        var ticket = await TicketAsync();

        var set = await ReadAsync<TicketResponse>(await Client.PatchTicketAsync(ticket.Id, new { storyPoints = 3, version = ticket.Version }));
        var changed = await ReadAsync<TicketResponse>(await Client.PatchTicketAsync(ticket.Id, new { storyPoints = 8, version = set!.Version }));
        var removed = await ReadAsync<TicketResponse>(await Client.PatchTicketAsync(ticket.Id, new { storyPoints = 0, version = changed!.Version }));

        Assert.Equal(3, set.StoryPoints);
        Assert.Equal(8, changed.StoryPoints);
        Assert.Null(removed!.StoryPoints);
        Assert.Equal(ticket.Version + 3, removed.Version);

        var activity = await Client.GetStringAsync($"/api/tickets/{ticket.Id}/activity");
        Assert.Equal(3, activity.Split("\"storyPoints\"").Length - 1);
    }

    [Fact]
    public async Task Sending_the_same_estimate_changes_nothing()
    {
        var ticket = await TicketAsync(storyPoints: 5);

        var same = await ReadAsync<TicketResponse>(await Client.PatchTicketAsync(ticket.Id, new { storyPoints = 5, version = ticket.Version }));

        Assert.Equal(ticket.Version, same!.Version);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(101)]
    public async Task Estimate_outside_1_to_100_returns_400(int points)
    {
        var ticket = await TicketAsync();

        var response = await Client.PatchTicketAsync(ticket.Id, new { storyPoints = points, version = ticket.Version });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Contains("storyPoints", problem!.Errors.Keys, StringComparer.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Estimating_a_ticket_does_not_mark_it_reviewed()
    {
        var ticket = await TicketAsync();

        var updated = await ReadAsync<TicketResponse>(await Client.PatchTicketAsync(ticket.Id, new { storyPoints = 2, version = ticket.Version }));

        Assert.True(updated!.IsUnreviewed);
    }

    [Fact]
    public async Task Sprint_adds_up_its_points_and_the_points_that_are_done()
    {
        var sprint = await Client.CreateSprintAsync();
        var done = await TicketAsync(sprint.Id, storyPoints: 5);
        await TicketAsync(sprint.Id, storyPoints: 3);
        await TicketAsync(sprint.Id);
        await Client.PatchTicketAsync(done.Id, new { status = "Resolved", version = done.Version });

        var sprints = await Client.GetFromJsonAsync<List<SprintResponse>>($"/api/projects/{ProjectKey}/sprints", ApiFactory.Json);

        var listed = Assert.Single(sprints!);
        Assert.Equal(8, listed.TotalPoints);
        Assert.Equal(5, listed.DonePoints);
        Assert.Equal(3, listed.Total);
        Assert.Equal(1, listed.Done);
    }

    [Fact]
    public async Task Burndown_shows_what_was_open_at_the_end_of_each_day()
    {
        var sprint = await Client.CreateSprintAsync();
        var first = await TicketAsync(sprint.Id, storyPoints: 5);
        var second = await TicketAsync(sprint.Id, storyPoints: 3);
        await TicketAsync(sprint.Id); // not estimated
        // The clock starts on 5 Dec 09:00; the sprint runs 5 to 9 Dec.
        (await Client.PostAsJsonAsync($"/api/sprints/{sprint.Id}/start", new { startDate = "2026-12-05", endDate = "2026-12-09" }, ApiFactory.Json))
            .EnsureSuccessStatusCode();

        Factory.Clock.Advance(TimeSpan.FromHours(5)); // 5 Dec 14:00
        await Client.PatchTicketAsync(first.Id, new { status = "Resolved", version = first.Version });
        Factory.Clock.Advance(TimeSpan.FromDays(1)); // 6 Dec 14:00
        await Client.PatchTicketAsync(second.Id, new { status = "Closed", version = second.Version });
        Factory.Clock.Advance(TimeSpan.FromDays(1)); // 7 Dec 14:00
        var reopened = await Client.GetTicketAsync(second.Id);
        await Client.PatchTicketAsync(second.Id, new { status = "InProgress", version = reopened.Version });

        var burndown = await BurndownAsync(sprint.Id);

        Assert.Equal(8, burndown.TotalPoints);
        Assert.Equal(3, burndown.TotalTickets);
        Assert.Equal(1, burndown.UnestimatedTickets);
        Assert.Equal(6, burndown.Days.Count); // the start plus five days
        Assert.Equal([8, 3, 0, 3, null, null], burndown.Days.Select(d => d.RemainingPoints));
        Assert.Equal([3, 2, 1, 2, null, null], burndown.Days.Select(d => d.RemainingTickets));
        Assert.Equal(new DateOnly(2026, 12, 5), burndown.Days[0].Date);
        Assert.Equal(new DateOnly(2026, 12, 9), burndown.Days[^1].Date);
    }

    [Fact]
    public async Task Burndown_of_a_planned_sprint_is_409_and_of_an_unknown_sprint_404()
    {
        var sprint = await Client.CreateSprintAsync();

        var planned = await Client.GetAsync($"/api/sprints/{sprint.Id}/burndown");
        var unknown = await Client.GetAsync("/api/sprints/9999/burndown");

        Assert.Equal(HttpStatusCode.Conflict, planned.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }

    [Fact]
    public async Task Burndown_counts_days_in_the_viewers_time_zone()
    {
        var sprint = await Client.CreateSprintAsync();
        var ticket = await TicketAsync(sprint.Id, storyPoints: 5);
        (await Client.PostAsJsonAsync($"/api/sprints/{sprint.Id}/start", new { startDate = "2026-12-06", endDate = "2026-12-08" }, ApiFactory.Json))
            .EnsureSuccessStatusCode();

        // 5 Dec 17:00 UTC is already 6 Dec 01:00 in Singapore (UTC+8): the sprint's first day has begun there.
        Factory.Clock.Advance(TimeSpan.FromHours(8));
        await Client.PatchTicketAsync(ticket.Id, new { status = "Resolved", version = ticket.Version });

        var utc = await BurndownAsync(sprint.Id);
        var singapore = (await Client.GetFromJsonAsync<SprintBurndownResponse>(
            $"/api/sprints/{sprint.Id}/burndown?tz=Asia/Singapore", ApiFactory.Json))!;

        Assert.All(utc.Days, d => Assert.Null(d.RemainingPoints));
        Assert.Equal([5, 0, null, null], singapore.Days.Select(d => d.RemainingPoints));
    }

    [Fact]
    public async Task Burndown_with_an_unknown_time_zone_counts_days_in_utc()
    {
        var sprint = await Client.CreateSprintAsync();
        await TicketAsync(sprint.Id, storyPoints: 5);
        (await Client.PostAsJsonAsync($"/api/sprints/{sprint.Id}/start", new { }, ApiFactory.Json)).EnsureSuccessStatusCode();

        // Browsers that cannot tell their zone report "Etc/Unknown"; the chart should still load.
        var unknown = await Client.GetFromJsonAsync<SprintBurndownResponse>(
            $"/api/sprints/{sprint.Id}/burndown?tz=Etc/Unknown", ApiFactory.Json);
        var utc = await BurndownAsync(sprint.Id);

        Assert.Equal(utc.Days, unknown!.Days);
        Assert.Equal(5, unknown.Days[0].RemainingPoints);
    }
}
