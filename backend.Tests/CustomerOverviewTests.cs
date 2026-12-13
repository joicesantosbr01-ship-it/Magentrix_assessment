using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Customers across all projects, and one customer's timeline.</summary>
public class CustomerOverviewTests : ApiTestBase
{
    private const string Ana = "ana@example.com";

    private async Task<List<CustomerOverview>> CustomersAsync() =>
        (await Client.GetFromJsonAsync<List<CustomerOverview>>("/api/customers", ApiFactory.Json))!;

    private async Task<List<CustomerTimelineItem>> TimelineAsync(string email) =>
        (await Client.GetFromJsonAsync<List<CustomerTimelineItem>>(
            $"/api/customers/timeline?email={Uri.EscapeDataString(email)}", ApiFactory.Json))!;

    private Task<TicketResponse> TicketAsync(
        string email = Ana, string name = "Ana Lima", string priority = "Medium", string project = ProjectKey, string title = "Cannot log in") =>
        Client.CreateAsync(TicketApi.NewTicket(
            title: title, customerEmail: email, customerName: name, priority: priority, projectKey: project));

    private async Task SetStatusAsync(TicketResponse ticket, string status) =>
        (await Client.PatchTicketAsync(ticket.Id, new { status, version = ticket.Version })).EnsureSuccessStatusCode();

    [Fact]
    public async Task One_email_in_any_case_is_one_customer_across_projects_named_as_on_the_newest_ticket()
    {
        (await Client.PostAsJsonAsync("/api/projects", new { name = "Billing", key = "BILL" }, ApiFactory.Json)).EnsureSuccessStatusCode();
        await TicketAsync(name: "Ana");
        Factory.Clock.Advance(TimeSpan.FromMinutes(5));
        await TicketAsync(email: "Ana@Example.com", name: "Ana Lima", project: "BILL");
        await TicketAsync(email: "bo@example.com", name: "Bo Chen");

        var customers = await CustomersAsync();

        Assert.Equal(["Ana Lima", "Bo Chen"], customers.Select(c => c.Name));
        var ana = customers[0];
        Assert.Equal("Ana@Example.com", ana.Email);
        Assert.Equal(2, ana.TicketCount);
        Assert.Equal([new ProjectTicketCount("BILL", 1), new ProjectTicketCount(ProjectKey, 1)], ana.Projects);
    }

    [Fact]
    public async Task Counts_tickets_per_priority_and_status_with_the_active_ones_apart()
    {
        var done = await TicketAsync(priority: "High");
        await TicketAsync(priority: "High");
        await TicketAsync(priority: "Low");
        Factory.Clock.Advance(TimeSpan.FromMinutes(5));
        await SetStatusAsync(done, "Resolved");

        var ana = Assert.Single(await CustomersAsync());

        Assert.Equal(new PriorityCount(2, 1), ana.Priorities.High);
        Assert.Equal(new PriorityCount(0, 0), ana.Priorities.Medium);
        Assert.Equal(new PriorityCount(1, 1), ana.Priorities.Low);
        Assert.Equal(new StatusCounts(2, 0, 1, 0), ana.Statuses);
        Assert.Equal(Factory.Clock.GetUtcNow().UtcDateTime, ana.LastActivityAt);
    }

    [Fact]
    public async Task A_target_counts_once_it_can_be_judged()
    {
        var inTime = await TicketAsync(priority: "High");
        await SetStatusAsync(inTime, "InProgress");
        var late = await TicketAsync(priority: "High");
        await TicketAsync(priority: "High"); // never answered
        Factory.Clock.Advance(TimeSpan.FromHours(5)); // past the 4h target
        await SetStatusAsync(late, "InProgress");
        await TicketAsync(priority: "Low"); // still within its 72h

        var ana = Assert.Single(await CustomersAsync());

        Assert.Equal((1, 2), (ana.TargetsMet, ana.TargetsMissed));
    }

    [Fact]
    public async Task No_tickets_means_no_customers() => Assert.Empty(await CustomersAsync());

    [Fact]
    public async Task Timeline_lists_openings_status_changes_and_comments_newest_first()
    {
        var first = await TicketAsync(title: "First problem");
        Factory.Clock.Advance(TimeSpan.FromMinutes(1));
        (await Client.PostAsJsonAsync($"/api/tickets/{first.Id}/comments", new { text = "Looking into it." }, ApiFactory.Json))
            .EnsureSuccessStatusCode();
        Factory.Clock.Advance(TimeSpan.FromMinutes(1));
        await SetStatusAsync(first, "Resolved");
        Factory.Clock.Advance(TimeSpan.FromMinutes(1));
        var second = await TicketAsync(title: "Second problem");
        await TicketAsync(email: "bo@example.com", name: "Bo Chen");

        var timeline = await TimelineAsync("ANA@example.com");

        Assert.Equal(
            [CustomerEventKind.Opened, CustomerEventKind.Status, CustomerEventKind.Comment, CustomerEventKind.Opened],
            timeline.Select(i => i.Kind));
        Assert.Equal((second.Id, $"{ProjectKey}-{second.Id}", "Second problem"), (timeline[0].TicketId, timeline[0].TicketKey, timeline[0].TicketTitle));
        Assert.Equal(TicketStatus.Resolved, timeline[1].Status);
        Assert.Equal("Looking into it.", timeline[2].Text);
        Assert.Null(timeline[3].Status);
    }

    [Theory]
    [InlineData("", HttpStatusCode.BadRequest)]
    [InlineData("nobody@example.com", HttpStatusCode.NotFound)]
    public async Task Timeline_of_a_missing_or_unknown_email_is_an_error(string email, HttpStatusCode expected)
    {
        await TicketAsync();

        var response = await Client.GetAsync($"/api/customers/timeline?email={email}");

        Assert.Equal(expected, response.StatusCode);
        Assert.NotNull(await ReadAsync<ProblemDetails>(response));
    }
}
