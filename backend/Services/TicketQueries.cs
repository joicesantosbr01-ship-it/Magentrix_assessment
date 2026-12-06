using System.Linq.Expressions;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Services;

/// <summary>A ticket plus whether anyone has touched it since creation; computed in the same SQL query.</summary>
public sealed class TicketRow
{
    public required Ticket Ticket { get; init; }
    public bool HasActivity { get; init; }
    public required string ProjectKey { get; init; }
    public string? SprintName { get; init; }
    public int AttachmentCount { get; init; }
}

/// <summary>
/// Filtering, sorting and projection as composable IQueryable steps, so all of it runs in the database
/// and the dashboard counts can reuse exactly the same definitions as the list.
/// </summary>
public static class TicketQueries
{
    public static IQueryable<TicketRow> Project(IQueryable<Ticket> tickets) =>
        tickets.Select(t => new TicketRow
        {
            Ticket = t,
            HasActivity = t.Comments.Any() ||
                t.Events.Any(e => e.Field != TicketFields.Created && e.Field != TicketFields.Sprint && e.Field != TicketFields.StoryPoints),
            ProjectKey = t.Project!.Key,
            SprintName = t.Sprint != null ? t.Sprint.Name : null,
            AttachmentCount = t.Attachments.Count(),
        });

    /// <summary>Narrows to a sprint id, the project's active sprint, or the backlog; null when the value is not one of those.</summary>
    public static IQueryable<Ticket>? InSprint(IQueryable<Ticket> tickets, string sprint)
    {
        var value = sprint.Trim();
        if (string.Equals(value, TicketListQuery.NoSprint, StringComparison.OrdinalIgnoreCase))
        {
            return tickets.Where(t => t.SprintId == null);
        }

        if (string.Equals(value, TicketListQuery.ActiveSprint, StringComparison.OrdinalIgnoreCase))
        {
            return tickets.Where(t => t.Sprint != null && t.Sprint.State == SprintState.Active);
        }

        return int.TryParse(value, out var id) && id > 0 ? tickets.Where(t => t.SprintId == id) : null;
    }

    public static IQueryable<Ticket> Filter(IQueryable<Ticket> tickets, TicketListQuery query, DateTime now)
    {
        if (query.Status.Count > 0)
        {
            var statuses = query.Status.Distinct().ToList();
            tickets = tickets.Where(t => statuses.Contains(t.Status));
        }

        if (query.Priority.Count > 0)
        {
            var priorities = query.Priority.Distinct().ToList();
            tickets = tickets.Where(t => priorities.Contains(t.Priority));
        }

        if (query.Type.Count > 0)
        {
            var types = query.Type.Distinct().ToList();
            tickets = tickets.Where(t => types.Contains(t.Type));
        }

        if (!string.IsNullOrWhiteSpace(query.Label))
        {
            var label = TicketRules.NormalizeLabel(query.Label);
            tickets = tickets.Where(t => t.Labels.Contains(label));
        }

        if (!string.IsNullOrWhiteSpace(query.Assignee))
        {
            var assignee = query.Assignee.Trim();
            tickets = string.Equals(assignee, TicketListQuery.Unassigned, StringComparison.OrdinalIgnoreCase)
                ? tickets.Where(t => t.Assignee == null)
                : tickets.Where(t => t.Assignee == assignee);
        }

        if (!string.IsNullOrWhiteSpace(query.Customer))
        {
            // Emails are stored as typed, so compare with the same lower-casing the search uses.
            var email = query.Customer.Trim().ToLowerInvariant();
            tickets = tickets.Where(t => SupportDbContext.UnicodeLower(t.CustomerEmail) == email);
        }

        if (query.View is { } view)
        {
            tickets = InView(tickets, view, now);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            // Both sides use the same Unicode-aware lower-casing; SQLite's lower() would leave "É" or "Ä" as they are.
            var term = query.Search.Trim().ToLowerInvariant();
            tickets = tickets.Where(t =>
                SupportDbContext.UnicodeLower(t.Title).Contains(term) ||
                SupportDbContext.UnicodeLower(t.Description).Contains(term) ||
                SupportDbContext.UnicodeLower(t.CustomerName).Contains(term) ||
                SupportDbContext.UnicodeLower(t.CustomerEmail).Contains(term));
        }

        return tickets;
    }

    public static IQueryable<Ticket> InView(IQueryable<Ticket> tickets, TicketView view, DateTime now) => view switch
    {
        TicketView.Unreviewed => tickets.Where(t =>
            t.Status == TicketStatus.Open &&
            !t.Comments.Any() &&
            !t.Events.Any(e => e.Field != TicketFields.Created && e.Field != TicketFields.Sprint && e.Field != TicketFields.StoryPoints)),
        TicketView.Overdue => tickets.Where(t =>
            t.FirstResponseAt == null &&
            (t.Status == TicketStatus.Open || t.Status == TicketStatus.InProgress) &&
            t.ResponseDueAt < now),
        TicketView.High => tickets.Where(t =>
            t.Priority == TicketPriority.High &&
            (t.Status == TicketStatus.Open || t.Status == TicketStatus.InProgress)),
        TicketView.Unassigned => tickets.Where(t =>
            t.Assignee == null &&
            (t.Status == TicketStatus.Open || t.Status == TicketStatus.InProgress)),
        _ => tickets,
    };

    public static IOrderedQueryable<Ticket> Sort(IQueryable<Ticket> tickets, TicketListQuery query, DateTime now)
    {
        var ascending = query.EffectiveSortDir == SortDirection.Asc;

        IOrderedQueryable<Ticket> ordered = query.SortBy switch
        {
            TicketSort.Created => ascending ? tickets.OrderBy(t => t.CreatedAt) : tickets.OrderByDescending(t => t.CreatedAt),
            TicketSort.Updated => ascending ? tickets.OrderBy(t => t.UpdatedAt) : tickets.OrderByDescending(t => t.UpdatedAt),
            TicketSort.Priority => ascending ? tickets.OrderBy(t => t.Priority) : tickets.OrderByDescending(t => t.Priority),
            TicketSort.Status => ascending ? tickets.OrderBy(t => t.Status) : tickets.OrderByDescending(t => t.Status),
            _ => SortByUrgency(tickets, ascending, now),
        };

        // Ties: newest first, then by id so paging is stable.
        return ordered.ThenByDescending(t => t.CreatedAt).ThenByDescending(t => t.Id);
    }

    /// <summary>
    /// Urgency rank, mirroring <see cref="ResponseTargets.Evaluate(Ticket, DateTime)"/>:
    /// 0 overdue, 1 due soon, 2 on track, 3 already responded but still open or in progress, 4 resolved or closed.
    /// Within a rank, High priority first, then the earliest response target.
    /// </summary>
    private static IOrderedQueryable<Ticket> SortByUrgency(IQueryable<Ticket> tickets, bool ascending, DateTime now)
    {
        var highSoon = now + ResponseTargets.DueSoonWindow(TicketPriority.High);
        var mediumSoon = now + ResponseTargets.DueSoonWindow(TicketPriority.Medium);
        var lowSoon = now + ResponseTargets.DueSoonWindow(TicketPriority.Low);

        Expression<Func<Ticket, int>> rank = t =>
            t.FirstResponseAt == null && (t.Status == TicketStatus.Open || t.Status == TicketStatus.InProgress)
                ? t.ResponseDueAt < now
                    ? 0
                    : (t.Priority == TicketPriority.High && t.ResponseDueAt <= highSoon) ||
                      (t.Priority == TicketPriority.Medium && t.ResponseDueAt <= mediumSoon) ||
                      (t.Priority == TicketPriority.Low && t.ResponseDueAt <= lowSoon)
                        ? 1
                        : 2
                : t.Status == TicketStatus.Open || t.Status == TicketStatus.InProgress
                    ? 3
                    : 4;

        var byRank = ascending ? tickets.OrderBy(rank) : tickets.OrderByDescending(rank);
        // Among tickets still waiting for a response, the one whose target falls first is the most urgent.
        // Responded and finished tickets have no deadline left, so they fall through to newest first.
        return byRank.ThenByDescending(t => t.Priority).ThenBy(t =>
            t.FirstResponseAt == null && (t.Status == TicketStatus.Open || t.Status == TicketStatus.InProgress)
                ? t.ResponseDueAt
                : (DateTime?)null);
    }
}
