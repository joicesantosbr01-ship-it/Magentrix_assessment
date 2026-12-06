namespace SupportDashboard.Api.Contracts;

public static class ProjectRules
{
    public const int NameMin = 3;
    public const int NameMax = 60;
    public const int KeyMin = 2;
    public const int KeyMax = 6;

    public const string NameMessage = "Name is required (3–60 characters).";
    public const string KeyMessage = "Key must be 2–6 letters.";
}

/// <summary>ActiveTickets counts Open and In Progress tickets; ActiveSprintName is null when no sprint is running.</summary>
public sealed record ProjectResponse(
    int Id,
    string Key,
    string Name,
    int ActiveTickets,
    string? ActiveSprintName,
    DateTime CreatedAt);

/// <summary>
/// One customer of a project, identified by email ignoring letter case. Name and Email are as written on the
/// customer's newest ticket; ActiveCount counts their Open and In Progress tickets.
/// </summary>
public sealed record CustomerSummary(string Name, string Email, int TicketCount, int ActiveCount);

public sealed class CreateProjectRequest
{
    public string? Name { get; init; }

    /// <summary>2–6 letters; stored in capitals. Used in ticket keys and URLs, and cannot be changed later.</summary>
    public string? Key { get; init; }
}
