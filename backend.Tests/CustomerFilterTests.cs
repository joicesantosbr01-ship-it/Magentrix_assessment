using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Services;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>The customer filter on the ticket list and the project's customer list behind it.</summary>
public class CustomerFilterTests : ApiTestBase
{
    private const string OtherProjectKey = "OPS";
    private const int OtherProjectId = 2;

    private static readonly DateTime Now = ApiFactory.Start.UtcDateTime;

    private static Ticket NewTicket(
        string title,
        string email,
        string customerName = "Ana Lima",
        TicketStatus status = TicketStatus.Open,
        double hoursAgo = 1,
        int projectId = ProjectId,
        string description = "Something is wrong.")
    {
        var created = Now.AddHours(-hoursAgo);
        var ticket = new Ticket
        {
            ProjectId = projectId,
            Title = title,
            Description = description,
            Status = status,
            Priority = TicketPriority.Medium,
            CustomerName = customerName,
            CustomerEmail = email,
            CreatedAt = created,
            UpdatedAt = created,
            ResponseDueAt = ResponseTargets.DueAt(created, TicketPriority.Medium),
        };
        ticket.Events.Add(new TicketEvent { Field = TicketFields.Created, Actor = "System", CreatedAt = created });
        return ticket;
    }

    private Task SeedAsync(params Ticket[] tickets) => Factory.WithDbAsync(async db =>
    {
        db.Tickets.AddRange(tickets);
        await db.SaveChangesAsync();
    });

    private Task AddOtherProjectAsync() => Factory.WithDbAsync(async db =>
    {
        db.Projects.Add(new Project { Key = OtherProjectKey, Name = "Operations", CreatedAt = Now });
        await db.SaveChangesAsync();
    });

    private async Task<List<string>> TitlesAsync(string query) =>
        (await Client.ListAsync(query)).Items.Select(t => t.Title).Order().ToList();

    private Task<List<CustomerSummary>?> CustomersAsync(string projectKey = ProjectKey) =>
        Client.GetFromJsonAsync<List<CustomerSummary>>($"/api/projects/{projectKey}/customers", ApiFactory.Json);

    [Fact]
    public async Task Customer_matches_the_whole_email_in_any_letter_case()
    {
        await SeedAsync(
            NewTicket("ana", "Ana@Example.com"),
            NewTicket("anabel", "anabel@example.com", "Anabel Cruz"),
            NewTicket("mentions ana", "tom@brightpath.co", "Tom Becker", description: "Forwarded from ana@example.com."));

        Assert.Equal(["ana"], await TitlesAsync("?customer=ana@example.com"));
        Assert.Equal(["ana"], await TitlesAsync("?customer=ANA@EXAMPLE.COM"));
        Assert.Empty(await TitlesAsync("?customer=example.com"));
    }

    [Fact]
    public async Task Customer_letter_case_is_ignored_beyond_ascii()
    {
        await SeedAsync(NewTicket("élodie", "ÉLODIE@exemple.fr", "Élodie Martin"));

        Assert.Equal(["élodie"], await TitlesAsync("?customer=élodie@exemple.fr"));
    }

    [Fact]
    public async Task Spaces_around_the_customer_are_ignored()
    {
        await SeedAsync(NewTicket("ana", "ana@example.com"), NewTicket("tom", "tom@brightpath.co"));

        Assert.Equal(["ana"], await TitlesAsync("?customer=%20ana@example.com%20"));
    }

    [Theory]
    [InlineData("?customer=")]
    [InlineData("?customer=%20%20")]
    public async Task Empty_customer_filters_nothing(string query)
    {
        await SeedAsync(NewTicket("ana", "ana@example.com"), NewTicket("tom", "tom@brightpath.co"));

        Assert.Equal(["ana", "tom"], await TitlesAsync(query));
    }

    [Fact]
    public async Task Customer_combines_with_status_and_project()
    {
        await AddOtherProjectAsync();
        await SeedAsync(
            NewTicket("open", "ana@example.com"),
            NewTicket("resolved", "ana@example.com", status: TicketStatus.Resolved),
            NewTicket("someone else open", "tom@brightpath.co"),
            NewTicket("other project", "ana@example.com", projectId: OtherProjectId));

        Assert.Equal(["open", "other project", "resolved"], await TitlesAsync("?customer=ana@example.com"));
        Assert.Equal(["open", "resolved"], await TitlesAsync($"?project={ProjectKey}&customer=ana@example.com"));
        Assert.Equal(["open"], await TitlesAsync($"?project={ProjectKey}&customer=ana@example.com&status=Open"));
        Assert.Equal(["other project"], await TitlesAsync($"?project={OtherProjectKey}&customer=Ana@Example.com"));
    }

    [Fact]
    public async Task Customer_over_254_characters_is_rejected()
    {
        var email = new string('a', 243) + "@example.com";

        var response = await Client.GetAsync($"/api/tickets?customer={email}");

        Assert.Equal(255, email.Length);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Equal(["Customer email can be at most 254 characters."], problem!.Errors["customer"]);
    }

    [Fact]
    public async Task Project_lists_one_customer_per_email_named_as_on_their_newest_ticket()
    {
        await SeedAsync(
            NewTicket("old", "ANA@example.com", "ana", hoursAgo: 30),
            NewTicket("newest", "Ana@Example.com", "Ana Lima", status: TicketStatus.InProgress, hoursAgo: 2),
            NewTicket("resolved", "ana@example.com", "Ana L.", status: TicketStatus.Resolved, hoursAgo: 10),
            NewTicket("closed", "tom@brightpath.co", "Tom Becker", status: TicketStatus.Closed));

        var customers = await CustomersAsync();

        Assert.Equal(
            [
                new CustomerSummary("Ana Lima", "Ana@Example.com", 3, 2),
                new CustomerSummary("Tom Becker", "tom@brightpath.co", 1, 0),
            ],
            customers);
    }

    [Fact]
    public async Task Same_created_time_takes_the_name_from_the_highest_id()
    {
        // Saved one at a time so the second surely gets the higher id.
        await SeedAsync(NewTicket("first", "ana@example.com", "Ana"));
        await SeedAsync(NewTicket("second", "ANA@example.com", "Ana Lima"));

        var customer = Assert.Single((await CustomersAsync())!);

        Assert.Equal(new CustomerSummary("Ana Lima", "ANA@example.com", 2, 2), customer);
    }

    [Fact]
    public async Task Customers_are_sorted_by_name_ignoring_case_then_by_email()
    {
        await SeedAsync(
            NewTicket("1", "carla@example.com", "Carla"),
            NewTicket("2", "bob@two.example", "bob"),
            NewTicket("3", "bob@one.example", "Bob"),
            NewTicket("4", "alice@example.com", "alice"));

        var customers = await CustomersAsync();

        Assert.Equal(
            ["alice@example.com", "bob@one.example", "bob@two.example", "carla@example.com"],
            customers!.Select(c => c.Email));
    }

    [Fact]
    public async Task Accented_names_sort_with_their_letter_not_after_z()
    {
        await SeedAsync(
            NewTicket("1", "zoe@example.com", "Zoe"),
            NewTicket("2", "elodie@exemple.fr", "Élodie"),
            NewTicket("3", "asa@exempel.se", "Åsa"),
            NewTicket("4", "bob@example.com", "Bob"));

        var customers = await CustomersAsync();

        Assert.Equal(["Åsa", "Bob", "Élodie", "Zoe"], customers!.Select(c => c.Name));
    }

    [Fact]
    public async Task Customers_of_other_projects_are_left_out()
    {
        await AddOtherProjectAsync();
        await SeedAsync(
            NewTicket("ours", "ana@example.com"),
            NewTicket("theirs", "ana@example.com", projectId: OtherProjectId),
            NewTicket("theirs only", "zoe@example.com", "Zoe", projectId: OtherProjectId));

        var ours = await CustomersAsync();
        var theirs = await CustomersAsync(OtherProjectKey.ToLowerInvariant());

        Assert.Equal([new CustomerSummary("Ana Lima", "ana@example.com", 1, 1)], ours);
        Assert.Equal(["ana@example.com", "zoe@example.com"], theirs!.Select(c => c.Email));
    }

    [Fact]
    public async Task Project_without_tickets_has_no_customers_and_unknown_project_is_404()
    {
        var customers = await CustomersAsync();
        var unknown = await Client.GetAsync("/api/projects/NOPE/customers");

        Assert.Empty(customers!);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Equal("application/problem+json", unknown.Content.Headers.ContentType?.MediaType);
    }
}
