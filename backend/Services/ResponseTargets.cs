using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Services;

public enum ResponseState
{
    OnTrack,
    DueSoon,
    Overdue,
    Met,
    Missed,
}

public sealed record ResponseStatus(ResponseState State, string Label);

/// <summary>
/// First-response targets per priority and the state derived from them. Pure functions of their inputs:
/// "now" is always passed in, so the rules are easy to test and cannot drift between list and detail views.
/// </summary>
public static class ResponseTargets
{
    public static TimeSpan TargetFor(TicketPriority priority) => priority switch
    {
        TicketPriority.High => TimeSpan.FromHours(4),
        TicketPriority.Medium => TimeSpan.FromHours(24),
        TicketPriority.Low => TimeSpan.FromHours(72),
        _ => throw new ArgumentOutOfRangeException(nameof(priority), priority, null),
    };

    /// <summary>A ticket is "due soon" in the last quarter of its target time.</summary>
    public static TimeSpan DueSoonWindow(TicketPriority priority) => TargetFor(priority) / 4;

    public static DateTime DueAt(DateTime createdAt, TicketPriority priority) => createdAt + TargetFor(priority);

    public static bool IsActive(TicketStatus status) => status is TicketStatus.Open or TicketStatus.InProgress;

    public static ResponseStatus Evaluate(Ticket ticket, DateTime now) =>
        Evaluate(ticket.Status, ticket.Priority, ticket.ResponseDueAt, ticket.FirstResponseAt, ticket.UpdatedAt, now);

    public static ResponseStatus Evaluate(
        TicketStatus status,
        TicketPriority priority,
        DateTime responseDueAt,
        DateTime? firstResponseAt,
        DateTime updatedAt,
        DateTime now)
    {
        // A ticket closed without a recorded response (only possible in imported data) is judged by when it was closed.
        var respondedAt = firstResponseAt ?? (IsActive(status) ? null : updatedAt);

        if (respondedAt is { } responded)
        {
            return responded <= responseDueAt
                ? new ResponseStatus(ResponseState.Met, "Met")
                : new ResponseStatus(ResponseState.Missed, $"Missed by {FormatDuration(responded - responseDueAt)}");
        }

        if (now > responseDueAt)
        {
            return new ResponseStatus(ResponseState.Overdue, $"Overdue {FormatDuration(now - responseDueAt)}");
        }

        var remaining = responseDueAt - now;
        var label = remaining < TimeSpan.FromMinutes(1) ? "Due now" : $"Due in {FormatDuration(remaining)}";
        var state = remaining <= DueSoonWindow(priority) ? ResponseState.DueSoon : ResponseState.OnTrack;
        return new ResponseStatus(state, label);
    }

    /// <summary>Formats a span as whole minutes, hours or days, rounded down: "30m", "3h", "2d".</summary>
    public static string FormatDuration(TimeSpan span)
    {
        if (span < TimeSpan.Zero)
        {
            span = span.Negate();
        }

        if (span.TotalMinutes < 60)
        {
            return $"{Math.Max(1, (int)span.TotalMinutes)}m";
        }

        return span.TotalHours < 48 ? $"{(int)span.TotalHours}h" : $"{(int)span.TotalDays}d";
    }
}
