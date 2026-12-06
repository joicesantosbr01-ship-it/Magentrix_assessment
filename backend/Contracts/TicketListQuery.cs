using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Contracts;

/// <summary>Saved views from the dashboard tiles and sidebar.</summary>
public enum TicketView
{
    /// <summary>Open, with no comments and no changes since creation.</summary>
    Unreviewed,
    /// <summary>No first response and past the response target.</summary>
    Overdue,
    /// <summary>High priority and Open or In Progress.</summary>
    High,
    /// <summary>No assignee and Open or In Progress.</summary>
    Unassigned,
}

public enum TicketSort
{
    Urgency,
    Created,
    Updated,
    Priority,
    Status,
}

public enum SortDirection
{
    Asc,
    Desc,
}

/// <summary>
/// Query string for GET /api/tickets. Repeat status, priority or type to match any of several values:
/// <c>?status=Open&amp;status=InProgress</c>. Use <c>assignee=none</c> for unassigned tickets,
/// <c>project=KEY</c> for one project, <c>sprint=active|none|id</c> for a sprint or the backlog and
/// <c>customer=EMAIL</c> for one customer's tickets.
/// </summary>
public sealed class TicketListQuery
{
    public const string Unassigned = "none";
    public const string NoSprint = "none";
    public const string ActiveSprint = "active";

    /// <summary>Project key; only that project's tickets are returned.</summary>
    [FromQuery(Name = "project")]
    [StringLength(20)]
    public string? Project { get; init; }

    /// <summary>A sprint id, <c>active</c> for the project's running sprint, or <c>none</c> for the backlog.</summary>
    [FromQuery(Name = "sprint")]
    [StringLength(20)]
    public string? Sprint { get; init; }

    [FromQuery(Name = "status")]
    public List<TicketStatus> Status { get; init; } = [];

    [FromQuery(Name = "priority")]
    public List<TicketPriority> Priority { get; init; } = [];

    [FromQuery(Name = "type")]
    public List<TicketType> Type { get; init; } = [];

    /// <summary>Only tickets that carry this label.</summary>
    [FromQuery(Name = "label")]
    [StringLength(TicketRules.LabelMax)]
    public string? Label { get; init; }

    /// <summary>
    /// A customer's email. Only tickets with exactly that email, ignoring letter case, are returned;
    /// unlike search, "ana@example.com" does not match "anabel@example.com".
    /// </summary>
    [FromQuery(Name = "customer")]
    [StringLength(TicketRules.EmailMax, ErrorMessage = "Customer email can be at most 254 characters.")]
    public string? Customer { get; init; }

    [FromQuery(Name = "assignee")]
    [StringLength(100)]
    public string? Assignee { get; init; }

    [FromQuery(Name = "view")]
    public TicketView? View { get; init; }

    [FromQuery(Name = "search")]
    [StringLength(200, ErrorMessage = "Search text can be at most 200 characters.")]
    public string? Search { get; init; }

    [FromQuery(Name = "sortBy")]
    public TicketSort SortBy { get; init; } = TicketSort.Urgency;

    /// <summary>When omitted: most urgent, newest, highest priority, or earliest in the workflow first.</summary>
    [FromQuery(Name = "sortDir")]
    public SortDirection? SortDir { get; init; }

    [FromQuery(Name = "page")]
    [Range(1, 100_000, ErrorMessage = "Page must be between 1 and 100000.")]
    public int Page { get; init; } = 1;

    [FromQuery(Name = "pageSize")]
    [Range(1, 100, ErrorMessage = "Page size must be between 1 and 100.")]
    public int PageSize { get; init; } = 25;

    public SortDirection EffectiveSortDir => SortDir ?? SortBy switch
    {
        TicketSort.Created or TicketSort.Updated or TicketSort.Priority => SortDirection.Desc,
        _ => SortDirection.Asc,
    };
}
