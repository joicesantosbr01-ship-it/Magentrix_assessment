using System.Globalization;
using Microsoft.EntityFrameworkCore;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Errors;

namespace SupportDashboard.Api.Services;

public interface ICustomerService
{
    /// <summary>Every customer across all projects, by name.</summary>
    Task<IReadOnlyList<CustomerOverview>> ListAsync(CancellationToken ct);

    /// <summary>The latest moments of one customer's tickets, newest first.</summary>
    Task<IReadOnlyList<CustomerTimelineItem>> TimelineAsync(string? email, CancellationToken ct);
}

public sealed class CustomerService(SupportDbContext db, TimeProvider time) : ICustomerService
{
    public const int TimelineLength = 50;

    public async Task<IReadOnlyList<CustomerOverview>> ListAsync(CancellationToken ct)
    {
        // There is no customer table: a customer is the email on their tickets. Only the columns needed are read,
        // and grouped here, which suits the hundreds of customers a desk of this size has.
        var tickets = await db.Tickets.AsNoTracking()
            .Select(t => new CustomerTicket(
                t.Id,
                t.CustomerName,
                t.CustomerEmail,
                t.Project!.Key,
                t.Status,
                t.Priority,
                t.CreatedAt,
                t.UpdatedAt,
                t.ResponseDueAt,
                t.FirstResponseAt))
            .ToListAsync(ct);

        var now = time.GetUtcNow().UtcDateTime;
        return tickets
            .GroupBy(t => t.Email.ToLowerInvariant())
            .Select(group => Overview(group.ToList(), now))
            // Culture-aware so accented names sort with their letter, as in the project's customer list.
            .OrderBy(c => c.Name, StringComparer.Create(CultureInfo.InvariantCulture, CompareOptions.IgnoreCase))
            .ThenBy(c => c.Email, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public async Task<IReadOnlyList<CustomerTimelineItem>> TimelineAsync(string? email, CancellationToken ct)
    {
        var wanted = email?.Trim().ToLowerInvariant() ?? string.Empty;
        if (wanted.Length is 0 or > TicketRules.EmailMax)
        {
            throw new RequestValidationException("email", "A customer email is required (up to 254 characters).");
        }

        // Compared as the ticket list's customer filter does, so both show the same tickets.
        var tickets = db.Tickets.AsNoTracking().Where(t => SupportDbContext.UnicodeLower(t.CustomerEmail) == wanted);
        if (!await tickets.AnyAsync(ct))
        {
            throw new NotFoundException($"There is no customer with the email '{email!.Trim()}'.");
        }

        // The newest of each kind is enough to find the newest of all three together.
        var events = await db.TicketEvents.AsNoTracking()
            .Where(e => tickets.Any(t => t.Id == e.TicketId))
            .Where(e => e.Field == TicketFields.Created || e.Field == TicketFields.Status)
            .OrderByDescending(e => e.CreatedAt).ThenByDescending(e => e.Id)
            .Take(TimelineLength)
            .Select(e => new
            {
                e.Field,
                e.TicketId,
                ProjectKey = e.Ticket!.Project!.Key,
                e.Ticket.Title,
                e.CreatedAt,
                e.Actor,
                e.ToValue,
            })
            .ToListAsync(ct);

        var comments = await db.Comments.AsNoTracking()
            .Where(c => tickets.Any(t => t.Id == c.TicketId))
            .OrderByDescending(c => c.CreatedAt).ThenByDescending(c => c.Id)
            .Take(TimelineLength)
            .Select(c => new
            {
                c.TicketId,
                ProjectKey = c.Ticket!.Project!.Key,
                c.Ticket.Title,
                c.CreatedAt,
                c.Author,
                c.Text,
            })
            .ToListAsync(ct);

        return events
            .Select(e => new CustomerTimelineItem(
                e.Field == TicketFields.Created ? CustomerEventKind.Opened : CustomerEventKind.Status,
                e.TicketId,
                TicketKey(e.ProjectKey, e.TicketId),
                e.Title,
                e.CreatedAt,
                e.Actor,
                e.Field == TicketFields.Status ? Enum.Parse<TicketStatus>(e.ToValue!) : null,
                null))
            .Concat(comments.Select(c => new CustomerTimelineItem(
                CustomerEventKind.Comment,
                c.TicketId,
                TicketKey(c.ProjectKey, c.TicketId),
                c.Title,
                c.CreatedAt,
                c.Author,
                null,
                c.Text)))
            .OrderByDescending(i => i.At)
            .ThenByDescending(i => i.TicketId)
            .Take(TimelineLength)
            .ToList();
    }

    private static CustomerOverview Overview(IReadOnlyList<CustomerTicket> tickets, DateTime now)
    {
        // The newest ticket has the most up-to-date spelling of name and email.
        var latest = tickets.MaxBy(t => (t.CreatedAt, t.Id))!;
        var outcomes = tickets
            .Select(t => ResponseTargets.Evaluate(t.Status, t.Priority, t.ResponseDueAt, t.FirstResponseAt, t.UpdatedAt, now).State)
            .ToList();

        PriorityCount Count(TicketPriority priority) => new(
            tickets.Count(t => t.Priority == priority),
            tickets.Count(t => t.Priority == priority && ResponseTargets.IsActive(t.Status)));

        int In(TicketStatus status) => tickets.Count(t => t.Status == status);

        return new CustomerOverview(
            latest.Name,
            latest.Email,
            tickets.Count,
            new PriorityBreakdown(Count(TicketPriority.High), Count(TicketPriority.Medium), Count(TicketPriority.Low)),
            new StatusCounts(In(TicketStatus.Open), In(TicketStatus.InProgress), In(TicketStatus.Resolved), In(TicketStatus.Closed)),
            tickets.GroupBy(t => t.ProjectKey)
                .Select(g => new ProjectTicketCount(g.Key, g.Count()))
                .OrderBy(p => p.Key, StringComparer.Ordinal)
                .ToList(),
            outcomes.Count(s => s == ResponseState.Met),
            outcomes.Count(s => s is ResponseState.Missed or ResponseState.Overdue),
            tickets.Max(t => t.UpdatedAt));
    }

    private static string TicketKey(string projectKey, int ticketId) => $"{projectKey}-{ticketId}";

    private sealed record CustomerTicket(
        int Id,
        string Name,
        string Email,
        string ProjectKey,
        TicketStatus Status,
        TicketPriority Priority,
        DateTime CreatedAt,
        DateTime UpdatedAt,
        DateTime ResponseDueAt,
        DateTime? FirstResponseAt);
}
