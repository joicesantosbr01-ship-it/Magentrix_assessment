using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Ticket type and labels: creating, changing, filtering and the project's label list.</summary>
public class TypeAndLabelTests : ApiTestBase
{
    private async Task<TicketResponse> TicketAsync(string? type = null, string[]? labels = null, string title = "Typed ticket")
    {
        var response = await Client.PostAsJsonAsync("/api/tickets", new
        {
            title,
            description = "Something to classify.",
            customerName = "Aisha Bello",
            customerEmail = "aisha@kindred.app",
            priority = "Medium",
            projectKey = ProjectKey,
            type,
            labels,
        }, ApiFactory.Json);
        response.EnsureSuccessStatusCode();
        return (await ReadAsync<TicketResponse>(response))!;
    }

    [Fact]
    public async Task New_ticket_is_a_question_without_labels_unless_told_otherwise()
    {
        var plain = await TicketAsync();
        var bug = await TicketAsync("Bug", [" Mobile App ", "payments", "PAYMENTS"]);

        Assert.Equal(TicketType.Question, plain.Type);
        Assert.Empty(plain.Labels);
        Assert.Equal(TicketType.Bug, bug.Type);
        Assert.Equal(["mobile-app", "payments"], bug.Labels);
    }

    [Fact]
    public async Task Type_and_labels_can_be_changed_and_each_change_is_recorded()
    {
        var ticket = await TicketAsync("Bug", ["payments"]);

        var typed = await ReadAsync<TicketResponse>(await Client.PatchTicketAsync(ticket.Id, new { type = "Incident", version = ticket.Version }));
        var labelled = await ReadAsync<TicketResponse>(await Client.PatchTicketAsync(ticket.Id, new { labels = new[] { "urgent", "payments" }, version = typed!.Version }));
        var cleared = await ReadAsync<TicketResponse>(await Client.PatchTicketAsync(ticket.Id, new { labels = Array.Empty<string>(), version = labelled!.Version }));

        Assert.Equal(TicketType.Incident, typed.Type);
        Assert.Equal(["payments", "urgent"], labelled.Labels);
        Assert.Empty(cleared!.Labels);
        Assert.Equal(ticket.Version + 3, cleared.Version);

        var activity = await Client.GetStringAsync($"/api/tickets/{ticket.Id}/activity");
        Assert.Contains("\"type\"", activity);
        Assert.Contains("payments, urgent", activity);
    }

    [Fact]
    public async Task Sending_the_same_labels_in_another_order_changes_nothing()
    {
        var ticket = await TicketAsync(labels: ["a", "b"]);

        var same = await ReadAsync<TicketResponse>(await Client.PatchTicketAsync(ticket.Id, new { labels = new[] { "B", "a" }, version = ticket.Version }));

        Assert.Equal(ticket.Version, same!.Version);
    }

    [Theory]
    [InlineData("has_underscore")]
    [InlineData("-leading-hyphen")]
    [InlineData("this-label-is-far-too-long-to-be-useful")]
    // Labels are ASCII only, the same rule as normalizeLabel in the frontend (label-charset-parity).
    [InlineData("x²")]
    [InlineData("vⅢ")]
    [InlineData("𝐀b")]
    [InlineData("İstanbul")]
    [InlineData("café")]
    public async Task Invalid_label_returns_400_naming_labels(string label)
    {
        var ticket = await TicketAsync();

        var response = await Client.PatchTicketAsync(ticket.Id, new { labels = new[] { label }, version = ticket.Version });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Equal(TicketRules.LabelsMessage, Assert.Single(problem!.Errors["labels"]));
    }

    [Fact]
    public async Task More_than_five_labels_returns_400()
    {
        var ticket = await TicketAsync();

        var response = await Client.PatchTicketAsync(ticket.Id, new { labels = new[] { "a", "b", "c", "d", "e", "f" }, version = ticket.Version });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task List_filters_by_type_and_by_label()
    {
        await TicketAsync("Bug", ["payments"], "Bug with payments");
        await TicketAsync("Incident", ["payments", "mobile"], "Incident on mobile");
        await TicketAsync("Question", title: "Plain question");

        var bugsAndIncidents = await Client.ListAsync($"?project={ProjectKey}&type=Bug&type=Incident");
        var payments = await Client.ListAsync($"?project={ProjectKey}&label=Payments");
        var mobileBugs = await Client.ListAsync($"?project={ProjectKey}&type=Bug&label=mobile");

        Assert.Equal(2, bugsAndIncidents.TotalCount);
        Assert.Equal(2, payments.TotalCount);
        Assert.Equal(0, mobileBugs.TotalCount);
    }

    [Fact]
    public async Task Project_lists_the_labels_its_tickets_use()
    {
        await TicketAsync(labels: ["payments", "mobile"]);
        await TicketAsync(labels: ["payments", "export"]);

        var labels = await Client.GetFromJsonAsync<List<string>>($"/api/projects/{ProjectKey}/labels", ApiFactory.Json);
        var unknown = await Client.GetAsync("/api/projects/NOPE/labels");

        Assert.Equal(["export", "mobile", "payments"], labels);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }
}
