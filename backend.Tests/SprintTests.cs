using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Scenarios from specs/sprints, the sprint parts of ticket-management and ticket-listing, and sprint activity.</summary>
public class SprintTests : ApiTestBase
{
    private Task<HttpResponseMessage> StartAsync(int sprintId, object? body = null) =>
        Client.PostAsJsonAsync($"/api/sprints/{sprintId}/start", body ?? new { }, ApiFactory.Json);

    private Task<HttpResponseMessage> CompleteAsync(int sprintId, int? moveOpenToSprintId = null) =>
        Client.PostAsJsonAsync($"/api/sprints/{sprintId}/complete", new { moveOpenToSprintId }, ApiFactory.Json);

    private async Task<List<SprintResponse>> SprintsAsync(string projectKey = ProjectKey) =>
        (await Client.GetFromJsonAsync<List<SprintResponse>>($"/api/projects/{projectKey}/sprints", ApiFactory.Json))!;

    private async Task<TicketResponse> TicketInAsync(int sprintId, string title = "Sprint ticket") =>
        await Client.CreateAsync(TicketApi.NewTicket(title: title, sprintId: sprintId));

    private async Task<SprintResponse> ActiveSprintAsync()
    {
        var sprint = await Client.CreateSprintAsync();
        await TicketInAsync(sprint.Id);
        (await StartAsync(sprint.Id)).EnsureSuccessStatusCode();
        return sprint;
    }

    // ---------------------------------------------------------------- create, edit, delete

    [Fact]
    public async Task Sprint_is_created_planned_with_a_default_name()
    {
        var first = await Client.CreateSprintAsync();
        var second = await Client.CreateSprintAsync();
        var named = await Client.CreateSprintAsync(new { name = " Refund week ", goal = "Clear refunds" });

        Assert.Equal(SprintState.Planned, first.State);
        Assert.Equal("Sprint 1", first.Name);
        Assert.Equal("Sprint 2", second.Name);
        Assert.Equal("Refund week", named.Name);
        Assert.Equal("Clear refunds", named.Goal);
        Assert.Equal(ProjectKey, first.ProjectKey);
    }

    [Fact]
    public async Task Sprint_in_an_unknown_project_is_404()
    {
        var response = await Client.PostAsJsonAsync("/api/projects/NOPE/sprints", new { }, ApiFactory.Json);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task End_date_before_start_date_returns_400_naming_the_end_date()
    {
        var sprint = await Client.CreateSprintAsync();

        var response = await Client.PatchAsJsonAsync($"/api/sprints/{sprint.Id}",
            new { startDate = "2026-12-10", endDate = "2026-12-01" }, ApiFactory.Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Contains("endDate", problem!.Errors.Keys);
    }

    [Fact]
    public async Task Name_goal_and_dates_can_be_edited_and_the_goal_cleared()
    {
        var sprint = await Client.CreateSprintAsync(new { goal = "Old goal" });

        var response = await Client.PatchAsJsonAsync($"/api/sprints/{sprint.Id}",
            new { name = "Renamed", goal = "", startDate = "2026-12-07", endDate = "2026-12-21" }, ApiFactory.Json);

        var updated = await ReadAsync<SprintResponse>(response);
        Assert.Equal("Renamed", updated!.Name);
        Assert.Null(updated.Goal);
        Assert.Equal(new DateOnly(2026, 12, 7), updated.StartDate);
        Assert.Equal(new DateOnly(2026, 12, 21), updated.EndDate);
    }

    [Fact]
    public async Task Deleting_a_planned_sprint_returns_its_tickets_to_the_backlog()
    {
        var sprint = await Client.CreateSprintAsync();
        var ticket = await TicketInAsync(sprint.Id);

        var response = await Client.DeleteAsync($"/api/sprints/{sprint.Id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Empty(await SprintsAsync());
        var after = await Client.GetTicketAsync(ticket.Id);
        Assert.Null(after.SprintId);
        Assert.Equal(2, after.Version);
    }

    [Fact]
    public async Task Active_and_completed_sprints_cannot_be_deleted()
    {
        var sprint = await ActiveSprintAsync();

        var whileActive = await Client.DeleteAsync($"/api/sprints/{sprint.Id}");
        await CompleteAsync(sprint.Id);
        var whenCompleted = await Client.DeleteAsync($"/api/sprints/{sprint.Id}");

        Assert.Equal(HttpStatusCode.Conflict, whileActive.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, whenCompleted.StatusCode);
    }

    // ---------------------------------------------------------------- start

    [Fact]
    public async Task Starting_a_sprint_makes_it_active_with_default_dates()
    {
        var sprint = await Client.CreateSprintAsync();
        await TicketInAsync(sprint.Id);

        var response = await StartAsync(sprint.Id);

        var started = await ReadAsync<SprintResponse>(response);
        Assert.Equal(SprintState.Active, started!.State);
        Assert.Equal(new DateOnly(2026, 12, 5), started.StartDate);
        Assert.Equal(new DateOnly(2026, 12, 19), started.EndDate);
    }

    [Fact]
    public async Task An_empty_sprint_cannot_be_started()
    {
        var sprint = await Client.CreateSprintAsync();

        var response = await StartAsync(sprint.Id);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("no tickets", (await ReadAsync<ProblemDetails>(response))!.Detail);
    }

    [Fact]
    public async Task A_second_sprint_cannot_be_started_while_one_is_active()
    {
        var running = await ActiveSprintAsync();
        var next = await Client.CreateSprintAsync();
        await TicketInAsync(next.Id);

        var response = await StartAsync(next.Id);
        var again = await StartAsync(running.Id);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("still active", (await ReadAsync<ProblemDetails>(response))!.Detail);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
    }

    [Fact]
    public async Task Each_project_can_have_its_own_active_sprint()
    {
        await ActiveSprintAsync();
        await Client.PostAsJsonAsync("/api/projects", new { name = "Billing", key = "BILL" }, ApiFactory.Json);
        var other = await Client.CreateSprintAsync(projectKey: "BILL");
        await Client.CreateAsync(TicketApi.NewTicket(projectKey: "BILL", sprintId: other.Id));

        var response = await StartAsync(other.Id);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // ---------------------------------------------------------------- complete

    [Fact]
    public async Task Completing_moves_unfinished_tickets_to_the_backlog_and_keeps_done_ones()
    {
        var sprint = await Client.CreateSprintAsync();
        var open = await TicketInAsync(sprint.Id, "still open");
        var working = await TicketInAsync(sprint.Id, "in progress");
        var done = await TicketInAsync(sprint.Id, "resolved");
        await Client.PatchTicketAsync(working.Id, new { status = "InProgress", version = 1 });
        await Client.PatchTicketAsync(done.Id, new { status = "Resolved", version = 1 });
        await StartAsync(sprint.Id);

        var response = await CompleteAsync(sprint.Id);

        var result = await ReadAsync<CompleteSprintResponse>(response);
        Assert.Equal(SprintState.Completed, result!.Sprint.State);
        Assert.Equal(2, result.MovedTickets);
        Assert.Equal("Backlog", result.MovedTo);
        Assert.Equal(1, result.Sprint.Total);
        Assert.Equal(1, result.Sprint.Done);
        Assert.Null((await Client.GetTicketAsync(open.Id)).SprintId);
        Assert.Null((await Client.GetTicketAsync(working.Id)).SprintId);
        Assert.Equal(sprint.Id, (await Client.GetTicketAsync(done.Id)).SprintId);
    }

    [Fact]
    public async Task Completing_can_move_unfinished_tickets_to_a_planned_sprint()
    {
        var sprint = await Client.CreateSprintAsync();
        var open = await TicketInAsync(sprint.Id);
        var next = await Client.CreateSprintAsync();
        await StartAsync(sprint.Id);

        var response = await CompleteAsync(sprint.Id, next.Id);

        var result = await ReadAsync<CompleteSprintResponse>(response);
        Assert.Equal("Sprint 2", result!.MovedTo);
        var moved = await Client.GetTicketAsync(open.Id);
        Assert.Equal(next.Id, moved.SprintId);
        Assert.Equal("Sprint 2", moved.SprintName);
    }

    [Fact]
    public async Task Completing_bumps_the_version_and_records_activity_on_each_moved_ticket()
    {
        var sprint = await Client.CreateSprintAsync();
        var open = await TicketInAsync(sprint.Id);
        await StartAsync(sprint.Id);

        await CompleteAsync(sprint.Id);

        var moved = await Client.GetTicketAsync(open.Id);
        Assert.Equal(2, moved.Version);
        var activity = await Client.GetFromJsonAsync<List<ActivityItem>>($"/api/tickets/{open.Id}/activity", ApiFactory.Json);
        var change = Assert.Single(activity!, a => a.Field == TicketFields.Sprint);
        Assert.Equal("Sprint 1", change.From);
        Assert.Equal("Backlog", change.To);

        // An edit based on the version from before the sprint was completed is refused.
        var stale = await Client.PatchTicketAsync(open.Id, new { title = "Edited elsewhere", version = 1 });
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
    }

    [Fact]
    public async Task Only_the_active_sprint_can_be_completed_and_the_target_must_be_planned_in_the_same_project()
    {
        var planned = await Client.CreateSprintAsync();
        var notActive = await CompleteAsync(planned.Id);

        var running = await ActiveSprintAsync();
        await Client.PostAsJsonAsync("/api/projects", new { name = "Billing", key = "BILL" }, ApiFactory.Json);
        var foreign = await Client.CreateSprintAsync(projectKey: "BILL");
        var wrongTarget = await CompleteAsync(running.Id, foreign.Id);
        var unknownTarget = await CompleteAsync(running.Id, 9999);

        Assert.Equal(HttpStatusCode.Conflict, notActive.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, wrongTarget.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, unknownTarget.StatusCode);
    }

    [Fact]
    public async Task A_completed_sprint_cannot_be_edited_or_given_tickets()
    {
        var sprint = await ActiveSprintAsync();
        await CompleteAsync(sprint.Id);
        var ticket = await Client.CreateAsync();

        var edit = await Client.PatchAsJsonAsync($"/api/sprints/{sprint.Id}", new { name = "Too late" }, ApiFactory.Json);
        var move = await Client.PatchTicketAsync(ticket.Id, new { sprintId = sprint.Id, version = 1 });

        Assert.Equal(HttpStatusCode.Conflict, edit.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, move.StatusCode);
        Assert.Null((await Client.GetTicketAsync(ticket.Id)).SprintId);
    }

    // ---------------------------------------------------------------- tickets and sprints

    [Fact]
    public async Task Ticket_moves_into_a_sprint_and_back_to_the_backlog_with_activity()
    {
        var sprint = await Client.CreateSprintAsync();
        var ticket = await Client.CreateAsync();

        var intoSprint = await ReadAsync<TicketResponse>(
            await Client.PatchTicketAsync(ticket.Id, new { sprintId = sprint.Id, version = 1 }));
        var toBacklog = await ReadAsync<TicketResponse>(
            await Client.PatchTicketAsync(ticket.Id, new { sprintId = 0, version = 2 }));

        Assert.Equal(sprint.Id, intoSprint!.SprintId);
        Assert.Equal("Sprint 1", intoSprint.SprintName);
        Assert.Equal(2, intoSprint.Version);
        Assert.Null(toBacklog!.SprintId);
        Assert.Equal(3, toBacklog.Version);

        var changes = (await Client.GetFromJsonAsync<List<ActivityItem>>($"/api/tickets/{ticket.Id}/activity", ApiFactory.Json))!
            .Where(a => a.Field == TicketFields.Sprint)
            .Select(a => (a.From, a.To));
        Assert.Equal([("Backlog", "Sprint 1"), ("Sprint 1", "Backlog")], changes);
    }

    [Fact]
    public async Task Planning_a_ticket_into_a_sprint_does_not_make_it_reviewed()
    {
        var sprint = await Client.CreateSprintAsync();
        var ticket = await Client.CreateAsync();

        await Client.PatchTicketAsync(ticket.Id, new { sprintId = sprint.Id, version = 1 });

        Assert.True((await Client.GetTicketAsync(ticket.Id)).IsUnreviewed);
        Assert.Equal(1, (await Client.ListAsync("?view=Unreviewed")).TotalCount);
    }

    [Fact]
    public async Task Sending_the_sprint_a_ticket_is_already_in_changes_nothing()
    {
        var sprint = await Client.CreateSprintAsync();
        var ticket = await TicketInAsync(sprint.Id);

        var same = await ReadAsync<TicketResponse>(
            await Client.PatchTicketAsync(ticket.Id, new { sprintId = sprint.Id, version = 1 }));

        Assert.Equal(1, same!.Version);
    }

    [Fact]
    public async Task Ticket_cannot_join_a_sprint_of_another_project_or_with_a_stale_version()
    {
        await Client.PostAsJsonAsync("/api/projects", new { name = "Billing", key = "BILL" }, ApiFactory.Json);
        var foreign = await Client.CreateSprintAsync(projectKey: "BILL");
        var own = await Client.CreateSprintAsync();
        var ticket = await Client.CreateAsync();

        var otherProject = await Client.PatchTicketAsync(ticket.Id, new { sprintId = foreign.Id, version = 1 });
        var createInForeign = await Client.PostAsJsonAsync("/api/tickets", TicketApi.NewTicket(sprintId: foreign.Id), ApiFactory.Json);
        await Client.PatchTicketAsync(ticket.Id, new { title = "Changed first", version = 1 });
        var stale = await Client.PatchTicketAsync(ticket.Id, new { sprintId = own.Id, version = 1 });

        Assert.Equal(HttpStatusCode.BadRequest, otherProject.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, createInForeign.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        Assert.Null((await Client.GetTicketAsync(ticket.Id)).SprintId);
    }

    [Fact]
    public async Task List_filters_by_sprint_id_active_sprint_and_backlog()
    {
        var running = await Client.CreateSprintAsync();
        await TicketInAsync(running.Id, "in the active sprint");
        await StartAsync(running.Id);
        var planned = await Client.CreateSprintAsync();
        await TicketInAsync(planned.Id, "in the planned sprint");
        await Client.CreateAsync(TicketApi.NewTicket(title: "in the backlog"));

        async Task<IEnumerable<string>> Titles(string sprint) =>
            (await Client.ListAsync($"?project={ProjectKey}&sprint={sprint}")).Items.Select(t => t.Title);

        Assert.Equal(["in the active sprint"], await Titles("active"));
        Assert.Equal(["in the planned sprint"], await Titles(planned.Id.ToString()));
        Assert.Equal(["in the backlog"], await Titles("none"));
        Assert.Equal(HttpStatusCode.BadRequest, (await Client.GetAsync("/api/tickets?sprint=soon")).StatusCode);
    }

    [Fact]
    public async Task Active_sprint_filter_is_empty_when_the_project_has_none()
    {
        var planned = await Client.CreateSprintAsync();
        await TicketInAsync(planned.Id);

        var page = await Client.ListAsync($"?project={ProjectKey}&sprint=active");

        Assert.Empty(page.Items);
    }

    [Fact]
    public async Task Sprints_are_listed_active_then_planned_then_completed_with_counts()
    {
        var first = await ActiveSprintAsync();
        await CompleteAsync(first.Id);
        var second = await Client.CreateSprintAsync();
        var third = await Client.CreateSprintAsync();
        var open = await TicketInAsync(third.Id, "open");
        var resolved = await TicketInAsync(third.Id, "resolved");
        await Client.PatchTicketAsync(resolved.Id, new { status = "Resolved", version = 1 });
        await StartAsync(third.Id);

        var sprints = await SprintsAsync();

        Assert.Equal([third.Id, second.Id, first.Id], sprints.Select(s => s.Id));
        Assert.Equal([SprintState.Active, SprintState.Planned, SprintState.Completed], sprints.Select(s => s.State));
        Assert.Equal(2, sprints[0].Total);
        Assert.Equal(1, sprints[0].Done);
        Assert.NotNull(open);
    }
}
