using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Contracts;

public static class SprintRules
{
    public const int NameMax = 60;
    public const int GoalMax = 200;
    public const int DefaultLengthDays = 14;

    public const string NameMessage = "Name is required (up to 60 characters).";
    public const string GoalMessage = "Goal can be at most 200 characters.";
    public const string EndDateMessage = "End date must be after the start date.";
}

/// <summary>
/// Total is every ticket in the sprint; Done counts the Resolved and Closed ones.
/// The point totals add up story points the same way; tickets without an estimate count as 0.
/// </summary>
public sealed record SprintResponse(
    int Id,
    string ProjectKey,
    string Name,
    string? Goal,
    DateOnly? StartDate,
    DateOnly? EndDate,
    SprintState State,
    int Total,
    int Done,
    int TotalPoints,
    int DonePoints,
    DateTime CreatedAt,
    DateTime? CompletedAt);

/// <summary>Everything is optional: with no name the sprint is called "Sprint N".</summary>
public sealed class CreateSprintRequest
{
    public string? Name { get; init; }
    public string? Goal { get; init; }
    public DateOnly? StartDate { get; init; }
    public DateOnly? EndDate { get; init; }
}

/// <summary>Partial update: a null property means "leave unchanged". Send an empty string to clear the goal.</summary>
public sealed class UpdateSprintRequest
{
    public string? Name { get; init; }
    public string? Goal { get; init; }
    public DateOnly? StartDate { get; init; }
    public DateOnly? EndDate { get; init; }
}

public sealed class StartSprintRequest
{
    public DateOnly? StartDate { get; init; }
    public DateOnly? EndDate { get; init; }
}

/// <summary>
/// Where the sprint's Open and In Progress tickets go: a planned sprint of the same project,
/// or the backlog when MoveOpenToSprintId is omitted.
/// </summary>
public sealed class CompleteSprintRequest
{
    public int? MoveOpenToSprintId { get; init; }
}

public sealed record CompleteSprintResponse(SprintResponse Sprint, int MovedTickets, string MovedTo);

/// <summary>
/// How much of a started sprint is still open, day by day. Day 0 is the start of the sprint; day N is the end
/// of its Nth day. Remaining values are null for days that have not begun. The scope is the tickets in the
/// sprint now, so a ticket added mid-sprint counts from the start.
/// </summary>
public sealed record SprintBurndownResponse(
    int SprintId,
    string Name,
    DateOnly StartDate,
    DateOnly EndDate,
    int TotalTickets,
    int TotalPoints,
    int UnestimatedTickets,
    IReadOnlyList<BurndownDay> Days);

/// <summary>Date is the sprint's first day for day 0, otherwise the day that ended.</summary>
public sealed record BurndownDay(int Day, DateOnly Date, int? RemainingPoints, int? RemainingTickets);
