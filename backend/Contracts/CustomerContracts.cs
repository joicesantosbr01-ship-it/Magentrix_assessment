using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Contracts;

/// <summary>How many of a customer's tickets have one priority; Active counts the Open and In Progress ones.</summary>
public sealed record PriorityCount(int Total, int Active);

public sealed record PriorityBreakdown(PriorityCount High, PriorityCount Medium, PriorityCount Low);

public sealed record ProjectTicketCount(string Key, int Total);

/// <summary>
/// One customer across all projects, identified by email ignoring letter case. Name and Email are as written on
/// their newest ticket. TargetsMet and TargetsMissed count the first response targets that can be judged: a ticket
/// still within its target is in neither.
/// </summary>
public sealed record CustomerOverview(
    string Name,
    string Email,
    int TicketCount,
    PriorityBreakdown Priorities,
    StatusCounts Statuses,
    IReadOnlyList<ProjectTicketCount> Projects,
    int TargetsMet,
    int TargetsMissed,
    DateTime LastActivityAt);

public enum CustomerEventKind
{
    /// <summary>The ticket was created.</summary>
    Opened,
    /// <summary>The ticket's status changed to <see cref="CustomerTimelineItem.Status"/>.</summary>
    Status,
    /// <summary>Someone commented.</summary>
    Comment,
}

/// <summary>One moment in a customer's history; Status is set for status changes and Text for comments.</summary>
public sealed record CustomerTimelineItem(
    CustomerEventKind Kind,
    int TicketId,
    string TicketKey,
    string TicketTitle,
    DateTime At,
    string Actor,
    TicketStatus? Status,
    string? Text);
