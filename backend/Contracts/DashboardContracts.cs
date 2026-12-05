namespace SupportDashboard.Api.Contracts;

public sealed record StatusCounts(int Open, int InProgress, int Resolved, int Closed);

/// <summary>Open + In Progress tickets for one assignee; Assignee is null for unassigned work.</summary>
public sealed record WorkloadEntry(string? Assignee, int Active, int High);

/// <summary>Everything the morning dashboard needs, in one request.</summary>
public sealed record DashboardSummary(
    StatusCounts ByStatus,
    int Total,
    int Unreviewed,
    int Overdue,
    int HighOpen,
    int UnassignedOpen,
    IReadOnlyList<WorkloadEntry> Workload);
