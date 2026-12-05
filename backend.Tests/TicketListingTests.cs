using System.Net;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Services;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Scenarios from specs/ticket-listing.</summary>
public class TicketListingTests : ApiTestBase
{
    private static readonly DateTime Now = ApiFactory.Start.UtcDateTime;

    private static Ticket NewTicket(
        string title,
        TicketStatus status = TicketStatus.Open,
        TicketPriority priority = TicketPriority.Medium,
        string? assignee = null,
        double hoursAgo = 1,
        double? respondedHoursAgo = null,
        string customerName = "Tom Becker",
        string email = "tom@brightpath.co",
        string description = "Something is wrong.")
    {
        var created = Now.AddHours(-hoursAgo);
        var ticket = new Ticket
        {
            ProjectId = ProjectId,
            Title = title,
            Description = description,
            Status = status,
            Priority = priority,
            Assignee = assignee,
            CustomerName = customerName,
            CustomerEmail = email,
            CreatedAt = created,
            UpdatedAt = created,
            ResponseDueAt = ResponseTargets.DueAt(created, priority),
            FirstResponseAt = respondedHoursAgo is { } r ? Now.AddHours(-r) : null,
        };
        ticket.Events.Add(new TicketEvent { Field = TicketFields.Created, Actor = "System", CreatedAt = created });
        return ticket;
    }

    private Task SeedAsync(params Ticket[] tickets) => Factory.WithDbAsync(async db =>
    {
        db.Tickets.AddRange(tickets);
        await db.SaveChangesAsync();
    });

    private async Task<List<string>> TitlesAsync(string query) =>
        (await Client.ListAsync(query)).Items.Select(t => t.Title).ToList();

    [Fact]
    public async Task First_page_defaults_to_25_items_with_the_total()
    {
        await SeedAsync(Enumerable.Range(1, 30).Select(i => NewTicket($"Ticket {i}", hoursAgo: i)).ToArray());

        var first = await Client.ListAsync();
        var second = await Client.ListAsync("?page=2");

        Assert.Equal((25, 30, 1, 25), (first.Items.Count, first.TotalCount, first.Page, first.PageSize));
        Assert.Equal(5, second.Items.Count);
        Assert.Empty(first.Items.Select(t => t.Id).Intersect(second.Items.Select(t => t.Id)));
    }

    [Theory]
    [InlineData("?pageSize=500")]
    [InlineData("?pageSize=0")]
    [InlineData("?page=0")]
    public async Task Paging_outside_the_limits_is_rejected(string query)
    {
        var response = await Client.GetAsync($"/api/tickets{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Repeated_filters_match_any_value_and_different_filters_all_apply()
    {
        await SeedAsync(
            NewTicket("open high", TicketStatus.Open, TicketPriority.High),
            NewTicket("progress high", TicketStatus.InProgress, TicketPriority.High),
            NewTicket("resolved high", TicketStatus.Resolved, TicketPriority.High),
            NewTicket("open low", TicketStatus.Open, TicketPriority.Low));

        var titles = await TitlesAsync("?status=Open&status=InProgress&priority=High&sortBy=created");

        Assert.Equal(["open high", "progress high"], titles.Order());
    }

    [Fact]
    public async Task Unknown_filter_value_returns_400_naming_it()
    {
        var response = await Client.GetAsync("/api/tickets?status=Pending");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("Pending", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Assignee_filter_matches_a_person_or_unassigned()
    {
        await SeedAsync(
            NewTicket("dana's", assignee: "Dana Lee"),
            NewTicket("sam's", assignee: "Sam Patel"),
            NewTicket("nobody's"));

        Assert.Equal(["nobody's"], await TitlesAsync("?assignee=none"));
        Assert.Equal(["dana's"], await TitlesAsync("?assignee=Dana%20Lee"));
    }

    [Fact]
    public async Task Overdue_view_returns_only_unanswered_tickets_past_their_target()
    {
        await SeedAsync(
            NewTicket("overdue", priority: TicketPriority.High, hoursAgo: 7),
            NewTicket("answered late", priority: TicketPriority.High, hoursAgo: 7, respondedHoursAgo: 1),
            NewTicket("still in time", priority: TicketPriority.High, hoursAgo: 2),
            NewTicket("closed old", TicketStatus.Closed, TicketPriority.High, hoursAgo: 50, respondedHoursAgo: 49));

        Assert.Equal(["overdue"], await TitlesAsync("?view=Overdue"));
    }

    [Fact]
    public async Task Unreviewed_view_returns_open_tickets_nobody_has_touched()
    {
        var touched = NewTicket("touched");
        touched.Events.Add(new TicketEvent { Field = TicketFields.Priority, Actor = "Alex Morgan", CreatedAt = Now });
        var commented = NewTicket("commented");
        commented.Comments.Add(new Comment { Author = "Alex Morgan", Text = "Hi", CreatedAt = Now });

        await SeedAsync(NewTicket("fresh"), touched, commented, NewTicket("resolved", TicketStatus.Resolved));

        Assert.Equal(["fresh"], await TitlesAsync("?view=Unreviewed"));
    }

    [Fact]
    public async Task High_and_unassigned_views_only_include_open_or_in_progress_work()
    {
        await SeedAsync(
            NewTicket("high open", priority: TicketPriority.High, assignee: "Dana Lee"),
            NewTicket("high closed", TicketStatus.Closed, TicketPriority.High),
            NewTicket("unassigned in progress", TicketStatus.InProgress),
            NewTicket("unassigned resolved", TicketStatus.Resolved));

        Assert.Equal(["high open"], await TitlesAsync("?view=High"));
        Assert.Equal(["unassigned in progress"], await TitlesAsync("?view=Unassigned"));
    }

    [Theory]
    [InlineData("NORTHWIND", "by email")]
    [InlineData("Priya", "by name")]
    [InlineData("REFUND", "by title")]
    [InlineData("duplicate shipments", "by description")]
    public async Task Search_ignores_case_across_title_description_and_customer(string term, string expected)
    {
        await SeedAsync(
            NewTicket("by email", email: "ops@northwind.io"),
            NewTicket("by name", customerName: "Priya Nair"),
            NewTicket("by title refund request"),
            NewTicket("by description", description: "We are seeing Duplicate Shipments."),
            NewTicket("unrelated"));

        var titles = await TitlesAsync($"?search={Uri.EscapeDataString(term)}");

        Assert.Single(titles);
        Assert.StartsWith(expected, titles[0]);
    }

    [Fact]
    public async Task Search_text_over_200_characters_is_rejected()
    {
        var response = await Client.GetAsync($"/api/tickets?search={new string('a', 201)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Sorting_by_priority_descending_puts_high_first()
    {
        await SeedAsync(
            NewTicket("low", priority: TicketPriority.Low),
            NewTicket("high", priority: TicketPriority.High),
            NewTicket("medium", priority: TicketPriority.Medium));

        Assert.Equal(["high", "medium", "low"], await TitlesAsync("?sortBy=Priority&sortDir=Desc"));
        Assert.Equal(["low", "medium", "high"], await TitlesAsync("?sortBy=Priority&sortDir=Asc"));
    }

    [Fact]
    public async Task Sorting_by_status_follows_the_workflow()
    {
        await SeedAsync(
            NewTicket("closed", TicketStatus.Closed),
            NewTicket("open", TicketStatus.Open),
            NewTicket("resolved", TicketStatus.Resolved),
            NewTicket("in progress", TicketStatus.InProgress));

        Assert.Equal(["open", "in progress", "resolved", "closed"], await TitlesAsync("?sortBy=Status"));
    }

    [Fact]
    public async Task Sorting_by_created_defaults_to_newest_first()
    {
        await SeedAsync(NewTicket("old", hoursAgo: 30), NewTicket("new", hoursAgo: 1), NewTicket("middle", hoursAgo: 10));

        Assert.Equal(["new", "middle", "old"], await TitlesAsync("?sortBy=Created"));
        Assert.Equal(["old", "middle", "new"], await TitlesAsync("?sortBy=Created&sortDir=Asc"));
    }

    [Fact]
    public async Task Sorting_by_updated_uses_the_last_change()
    {
        var recentlyTouched = NewTicket("touched", hoursAgo: 30);
        recentlyTouched.UpdatedAt = Now.AddMinutes(-5);
        await SeedAsync(recentlyTouched, NewTicket("fresh", hoursAgo: 1));

        Assert.Equal(["touched", "fresh"], await TitlesAsync("?sortBy=Updated"));
    }

    [Fact]
    public async Task Ties_are_broken_by_newest_created_first()
    {
        await SeedAsync(
            NewTicket("older", priority: TicketPriority.High, hoursAgo: 3),
            NewTicket("newer", priority: TicketPriority.High, hoursAgo: 1));

        Assert.Equal(["newer", "older"], await TitlesAsync("?sortBy=Priority"));
    }

    [Fact]
    public async Task Default_order_is_overdue_then_due_soon_then_the_rest_each_high_to_low()
    {
        await SeedAsync(
            NewTicket("answered high", priority: TicketPriority.High, hoursAgo: 1, respondedHoursAgo: 0.5),
            NewTicket("on track low", priority: TicketPriority.Low, hoursAgo: 1),
            NewTicket("on track high", priority: TicketPriority.High, hoursAgo: 1),
            NewTicket("due soon medium", priority: TicketPriority.Medium, hoursAgo: 20),
            NewTicket("overdue low", priority: TicketPriority.Low, hoursAgo: 80),
            NewTicket("due soon high", priority: TicketPriority.High, hoursAgo: 3.5),
            NewTicket("overdue high", priority: TicketPriority.High, hoursAgo: 6));

        Assert.Equal(
            ["overdue high", "overdue low", "due soon high", "due soon medium", "on track high", "on track low", "answered high"],
            await TitlesAsync(""));
    }

    [Fact]
    public async Task Each_row_carries_its_response_state()
    {
        await SeedAsync(NewTicket("overdue", priority: TicketPriority.High, hoursAgo: 7));

        var ticket = (await Client.ListAsync()).Items.Single();

        Assert.Equal(ResponseState.Overdue, ticket.ResponseState);
        Assert.Equal("Overdue 3h", ticket.ResponseLabel);
    }
}
