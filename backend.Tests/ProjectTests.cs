using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Scenarios from specs/projects, plus project scoping of tickets and dashboard figures.</summary>
public class ProjectTests : ApiTestBase
{
    private Task<HttpResponseMessage> CreateProjectAsync(string? name, string? key) =>
        Client.PostAsJsonAsync("/api/projects", new { name, key }, ApiFactory.Json);

    [Fact]
    public async Task Project_is_created_with_its_key_in_capitals()
    {
        var response = await CreateProjectAsync("  Billing ", "bill");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var project = await ReadAsync<ProjectResponse>(response);
        Assert.Equal("BILL", project!.Key);
        Assert.Equal("Billing", project.Name);
        Assert.Equal("/api/projects/BILL", response.Headers.Location?.AbsolutePath);
    }

    [Theory]
    [InlineData("Billing", "b1", "key")]
    [InlineData("Billing", "B", "key")]
    [InlineData("Billing", "TOOLONGKEY", "key")]
    [InlineData("Billing", null, "key")]
    [InlineData("Bi", "BILL", "name")]
    [InlineData(null, "BILL", "name")]
    public async Task Invalid_project_returns_400_naming_the_field(string? name, string? key, string field)
    {
        var response = await CreateProjectAsync(name, key);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Contains(field, problem!.Errors.Keys);
    }

    [Fact]
    public async Task Duplicate_key_returns_409()
    {
        var response = await CreateProjectAsync("Second support", ProjectKey.ToLowerInvariant());

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await ReadAsync<ProblemDetails>(response);
        Assert.Equal("Key already in use", problem!.Title);
    }

    [Fact]
    public async Task Project_is_found_by_key_in_any_letter_case_and_unknown_key_is_404()
    {
        var found = await Client.GetFromJsonAsync<ProjectResponse>("/api/projects/sup", ApiFactory.Json);
        var missing = await Client.GetAsync("/api/projects/NOPE");

        Assert.Equal(ProjectKey, found!.Key);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task List_is_ordered_by_name_with_active_ticket_count()
    {
        await CreateProjectAsync("Accounts", "ACCT");
        await Client.CreateAsync();
        var resolved = await Client.CreateAsync();
        await Client.PatchTicketAsync(resolved.Id, new { status = "Resolved", version = 1 });

        var projects = (await Client.GetFromJsonAsync<List<ProjectResponse>>("/api/projects", ApiFactory.Json))!;

        Assert.Equal(["Accounts", "Support"], projects.Select(p => p.Name));
        Assert.Equal(0, projects[0].ActiveTickets);
        Assert.Equal(1, projects[1].ActiveTickets);
    }

    [Fact]
    public async Task Ticket_is_created_in_its_project_with_a_display_key()
    {
        await CreateProjectAsync("Billing", "BILL");

        var ticket = await Client.CreateAsync(TicketApi.NewTicket(projectKey: "bill"));

        Assert.Equal("BILL", ticket.ProjectKey);
        Assert.Equal($"BILL-{ticket.Id}", ticket.Key);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("NOPE")]
    public async Task Ticket_without_a_known_project_returns_400(string? projectKey)
    {
        var response = await Client.PostAsJsonAsync("/api/tickets", TicketApi.NewTicket(projectKey: projectKey), ApiFactory.Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Contains(problem!.Errors.Keys, k => k.Equals("projectKey", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Update_cannot_move_a_ticket_to_another_project()
    {
        await CreateProjectAsync("Billing", "BILL");
        var ticket = await Client.CreateAsync();

        await Client.PatchTicketAsync(ticket.Id, new { projectKey = "BILL", title = "Renamed ticket", version = 1 });

        Assert.Equal(ProjectKey, (await Client.GetTicketAsync(ticket.Id)).ProjectKey);
    }

    [Fact]
    public async Task List_filters_by_project_and_rejects_an_unknown_one()
    {
        await CreateProjectAsync("Billing", "BILL");
        await Client.CreateAsync(TicketApi.NewTicket(title: "support one"));
        await Client.CreateAsync(TicketApi.NewTicket(title: "billing one", projectKey: "BILL"));

        var billing = await Client.ListAsync("?project=BILL");
        var unknown = await Client.GetAsync("/api/tickets?project=NOPE");

        Assert.Equal(["billing one"], billing.Items.Select(t => t.Title));
        Assert.Equal(1, billing.TotalCount);
        Assert.Equal(HttpStatusCode.BadRequest, unknown.StatusCode);
    }

    [Fact]
    public async Task Summary_counts_only_the_projects_tickets_or_all_tickets_without_a_project()
    {
        await CreateProjectAsync("Billing", "BILL");
        await Client.CreateAsync();
        await Client.CreateAsync();
        await Client.CreateAsync(TicketApi.NewTicket(projectKey: "BILL", priority: "High"));

        var support = await Client.GetFromJsonAsync<DashboardSummary>("/api/dashboard/summary?project=SUP", ApiFactory.Json);
        var billing = await Client.GetFromJsonAsync<DashboardSummary>("/api/dashboard/summary?project=BILL", ApiFactory.Json);
        var all = await Client.GetFromJsonAsync<DashboardSummary>("/api/dashboard/summary", ApiFactory.Json);
        var unknown = await Client.GetAsync("/api/dashboard/summary?project=NOPE");

        Assert.Equal(2, support!.Total);
        Assert.Equal(2, support.Unreviewed);
        Assert.Equal(0, support.HighOpen);
        Assert.Equal(1, billing!.Total);
        Assert.Equal(1, billing.HighOpen);
        Assert.Equal(3, all!.Total);
        Assert.Equal(1, all.HighOpen);
        Assert.Equal(HttpStatusCode.BadRequest, unknown.StatusCode);
    }

    [Theory]
    [InlineData("ALL")]
    [InlineData("all")]
    [InlineData("All")]
    public async Task Key_all_is_reserved_in_any_letter_case(string key)
    {
        var response = await CreateProjectAsync("Everything", key);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Equal(["ALL is reserved for the all-projects view."], problem!.Errors["key"]);
    }

    [Fact]
    public async Task Keys_that_only_contain_all_are_allowed()
    {
        var response = await CreateProjectAsync("Allies", "ALLY");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task Labels_endpoint_lists_labels_of_every_project_once_alphabetically()
    {
        await CreateProjectAsync("Billing", "BILL");
        await CreateLabelledTicketAsync(ProjectKey, "payments", "mobile");
        await CreateLabelledTicketAsync("BILL", "payments", "export");

        var all = await Client.GetFromJsonAsync<List<string>>("/api/labels", ApiFactory.Json);
        var billing = await Client.GetFromJsonAsync<List<string>>("/api/projects/BILL/labels", ApiFactory.Json);

        Assert.Equal(["export", "mobile", "payments"], all);
        Assert.Equal(["export", "payments"], billing);
    }

    [Fact]
    public async Task Labels_endpoint_is_empty_without_labelled_tickets()
    {
        await Client.CreateAsync();

        Assert.Empty((await Client.GetFromJsonAsync<List<string>>("/api/labels", ApiFactory.Json))!);
    }

    private async Task CreateLabelledTicketAsync(string projectKey, params string[] labels) =>
        (await Client.PostAsJsonAsync("/api/tickets", new
        {
            title = "Labelled ticket",
            description = "Has labels.",
            customerName = "Aisha Bello",
            customerEmail = "aisha@kindred.app",
            priority = "Medium",
            projectKey,
            labels,
        }, ApiFactory.Json)).EnsureSuccessStatusCode();
}
