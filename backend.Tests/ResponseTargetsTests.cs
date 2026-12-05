using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Services;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Scenarios from specs/response-targets.</summary>
public class ResponseTargetsTests
{
    private static readonly DateTime Created = new(2026, 12, 5, 9, 0, 0, DateTimeKind.Utc);

    private static ResponseStatus Evaluate(
        TicketPriority priority,
        TimeSpan elapsed,
        TimeSpan? respondedAfter = null,
        TicketStatus status = TicketStatus.Open) =>
        ResponseTargets.Evaluate(
            status,
            priority,
            ResponseTargets.DueAt(Created, priority),
            respondedAfter is { } r ? Created + r : null,
            updatedAt: Created + elapsed,
            now: Created + elapsed);

    [Theory]
    [InlineData(TicketPriority.High, 4)]
    [InlineData(TicketPriority.Medium, 24)]
    [InlineData(TicketPriority.Low, 72)]
    public void Target_depends_on_priority(TicketPriority priority, int hours)
    {
        Assert.Equal(Created.AddHours(hours), ResponseTargets.DueAt(Created, priority));
    }

    [Fact]
    public void High_priority_created_at_9_is_due_at_13()
    {
        Assert.Equal(new DateTime(2026, 12, 5, 13, 0, 0, DateTimeKind.Utc), ResponseTargets.DueAt(Created, TicketPriority.High));
    }

    [Fact]
    public void Unanswered_high_ticket_created_7_hours_ago_is_overdue_by_3h()
    {
        var result = Evaluate(TicketPriority.High, TimeSpan.FromHours(7));

        Assert.Equal(new ResponseStatus(ResponseState.Overdue, "Overdue 3h"), result);
    }

    [Fact]
    public void Unanswered_high_ticket_created_3h30_ago_is_due_soon()
    {
        var result = Evaluate(TicketPriority.High, TimeSpan.FromMinutes(210));

        Assert.Equal(new ResponseStatus(ResponseState.DueSoon, "Due in 30m"), result);
    }

    [Fact]
    public void Medium_ticket_answered_after_2_hours_met_its_target()
    {
        var result = Evaluate(TicketPriority.Medium, TimeSpan.FromHours(30), respondedAfter: TimeSpan.FromHours(2));

        Assert.Equal(new ResponseStatus(ResponseState.Met, "Met"), result);
    }

    [Fact]
    public void Answer_exactly_at_the_due_time_counts_as_met()
    {
        var result = Evaluate(TicketPriority.High, TimeSpan.FromHours(5), respondedAfter: TimeSpan.FromHours(4));

        Assert.Equal(ResponseState.Met, result.State);
    }

    [Fact]
    public void Late_answer_is_missed_with_how_late_it_was()
    {
        var result = Evaluate(TicketPriority.High, TimeSpan.FromHours(10), respondedAfter: TimeSpan.FromHours(6));

        Assert.Equal(new ResponseStatus(ResponseState.Missed, "Missed by 2h"), result);
    }

    [Fact]
    public void Exactly_at_the_due_time_is_not_yet_overdue()
    {
        var result = Evaluate(TicketPriority.High, TimeSpan.FromHours(4));

        Assert.Equal(new ResponseStatus(ResponseState.DueSoon, "Due now"), result);
    }

    [Fact]
    public void One_second_past_the_due_time_is_overdue()
    {
        var result = Evaluate(TicketPriority.High, TimeSpan.FromHours(4) + TimeSpan.FromSeconds(1));

        Assert.Equal(new ResponseStatus(ResponseState.Overdue, "Overdue 1m"), result);
    }

    [Theory]
    [InlineData(TicketPriority.High, 180, ResponseState.DueSoon)]   // exactly 1h (25% of 4h) left
    [InlineData(TicketPriority.High, 179, ResponseState.OnTrack)]   // 1h 1m left
    [InlineData(TicketPriority.Medium, 1080, ResponseState.DueSoon)] // exactly 6h of 24h left
    [InlineData(TicketPriority.Medium, 1079, ResponseState.OnTrack)]
    [InlineData(TicketPriority.Low, 3240, ResponseState.DueSoon)]   // exactly 18h of 72h left
    [InlineData(TicketPriority.Low, 3239, ResponseState.OnTrack)]
    public void Due_soon_starts_in_the_last_quarter_of_the_target(TicketPriority priority, int minutesElapsed, ResponseState expected)
    {
        var result = Evaluate(priority, TimeSpan.FromMinutes(minutesElapsed));

        Assert.Equal(expected, result.State);
    }

    [Fact]
    public void Ticket_closed_without_a_recorded_response_is_judged_by_its_close_time()
    {
        var closedInTime = Evaluate(TicketPriority.High, TimeSpan.FromHours(3), status: TicketStatus.Closed);
        var closedLate = Evaluate(TicketPriority.High, TimeSpan.FromHours(9), status: TicketStatus.Closed);

        Assert.Equal(ResponseState.Met, closedInTime.State);
        Assert.Equal(new ResponseStatus(ResponseState.Missed, "Missed by 5h"), closedLate);
    }

    [Theory]
    [InlineData(0.5, "1m")]
    [InlineData(59, "59m")]
    [InlineData(60, "1h")]
    [InlineData(3 * 60 + 59, "3h 59m")]
    [InlineData(47 * 60 + 59, "47h 59m")]
    [InlineData(48 * 60, "2d")]
    [InlineData(48 * 60 + 59, "2d")]
    [InlineData(71 * 60 + 59, "2d 23h")]
    [InlineData(80 * 60, "3d 8h")]
    public void Durations_use_at_most_two_units_and_drop_a_zero_one(double minutes, string expected)
    {
        Assert.Equal(expected, ResponseTargets.FormatDuration(TimeSpan.FromMinutes(minutes)));
    }
}

/// <summary>Unreviewed and response fields as the API reports them.</summary>
public class UnreviewedTests : ApiTestBase
{
    [Fact]
    public async Task New_open_ticket_is_unreviewed()
    {
        var ticket = await Client.CreateAsync();

        Assert.True(ticket.IsUnreviewed);
        Assert.True((await Client.GetTicketAsync(ticket.Id)).IsUnreviewed);
    }

    [Fact]
    public async Task Changing_a_field_marks_it_reviewed()
    {
        var ticket = await Client.CreateAsync();

        await Client.PatchTicketAsync(ticket.Id, new { priority = "High", version = 1 });

        Assert.False((await Client.GetTicketAsync(ticket.Id)).IsUnreviewed);
    }

    [Fact]
    public async Task Moving_out_of_open_marks_it_reviewed_and_counts_as_first_response()
    {
        var ticket = await Client.CreateAsync();
        Factory.Clock.Advance(TimeSpan.FromHours(1));

        await Client.PatchTicketAsync(ticket.Id, new { status = "InProgress", version = 1 });

        var updated = await Client.GetTicketAsync(ticket.Id);
        Assert.False(updated.IsUnreviewed);
        Assert.Equal(ticket.CreatedAt.AddHours(1), updated.FirstResponseAt);
        Assert.Equal(ResponseState.Met, updated.ResponseState);
    }

    [Fact]
    public async Task Response_state_is_computed_at_request_time()
    {
        var ticket = await Client.CreateAsync(TicketApi.NewTicket(priority: "High"));
        Assert.Equal(ResponseState.OnTrack, ticket.ResponseState);

        Factory.Clock.Advance(TimeSpan.FromHours(7));

        var later = await Client.GetTicketAsync(ticket.Id);
        Assert.Equal(ResponseState.Overdue, later.ResponseState);
        Assert.Equal("Overdue 3h", later.ResponseLabel);
    }
}
