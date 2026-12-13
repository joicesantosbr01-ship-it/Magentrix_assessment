using System.Text.Json.Serialization;

namespace SupportDashboard.Api.Contracts;

public static class ProjectRules
{
    public const int NameMin = 3;
    public const int NameMax = 60;
    public const int KeyMin = 2;
    public const int KeyMax = 6;

    /// <summary>The key of the frontend's "all projects" view; no project can use it.</summary>
    public const string ReservedKey = "ALL";

    public const string NameMessage = "Name is required (3–60 characters).";
    public const string KeyMessage = "Key must be 2–6 letters.";
    public const string ReservedKeyMessage = "ALL is reserved for the all-projects view.";
}

/// <summary>ActiveTickets counts Open and In Progress tickets.</summary>
public sealed record ProjectResponse(
    int Id,
    string Key,
    string Name,
    int ActiveTickets,
    DateTime CreatedAt);

/// <summary>
/// One customer of a project, identified by email ignoring letter case. Name and Email are as written on the
/// customer's newest ticket; ActiveCount counts their Open and In Progress tickets.
/// </summary>
public sealed record CustomerSummary(string Name, string Email, int TicketCount, int ActiveCount);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class CreateProjectRequest
{
    public string? Name { get; init; }

    /// <summary>2–6 letters; stored in capitals. Used in ticket keys and URLs, and cannot be changed later.</summary>
    public string? Key { get; init; }
}
