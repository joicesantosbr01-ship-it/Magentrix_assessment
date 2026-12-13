using Microsoft.EntityFrameworkCore;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Services;

public interface IDashboardService
{
    /// <summary>Summarises one project's tickets; without a project key, all tickets. An unknown key is a 400.</summary>
    Task<DashboardSummary> GetSummaryAsync(string? projectKey, CancellationToken ct);
}

/// <summary>
/// Counts reuse <see cref="TicketQueries.InView"/>, so a tile's number always equals the number of
/// tickets the list shows when that tile is selected.
/// </summary>
public sealed class DashboardService(SupportDbContext db, IProjectService projects, TimeProvider time) : IDashboardService
{
    public async Task<DashboardSummary> GetSummaryAsync(string? projectKey, CancellationToken ct)
    {
        var now = time.GetUtcNow().UtcDateTime;
        var tickets = db.Tickets.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(projectKey))
        {
            var project = await projects.RequireAsync(projectKey, "project", ct);
            tickets = tickets.Where(t => t.ProjectId == project.Id);
        }

        var byStatus = await tickets
            .GroupBy(t => t.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Status, x => x.Count, ct);

        int CountOf(TicketStatus status) => byStatus.GetValueOrDefault(status);

        var unreviewed = await TicketQueries.InView(tickets, TicketView.Unreviewed, now).CountAsync(ct);
        var overdue = await TicketQueries.InView(tickets, TicketView.Overdue, now).CountAsync(ct);
        var highOpen = await TicketQueries.InView(tickets, TicketView.High, now).CountAsync(ct);
        var unassignedOpen = await TicketQueries.InView(tickets, TicketView.Unassigned, now).CountAsync(ct);

        var active = await tickets
            .Where(t => t.Status == TicketStatus.Open || t.Status == TicketStatus.InProgress)
            .GroupBy(t => t.Assignee)
            .Select(g => new
            {
                Assignee = g.Key,
                Active = g.Count(),
                High = g.Count(t => t.Priority == TicketPriority.High),
            })
            .ToListAsync(ct);

        // Every team member appears, even with nothing assigned, so an idle person is visible too.
        var workload = Team.Members
            .Select(member => active.FirstOrDefault(a => a.Assignee == member) is { } row
                ? new WorkloadEntry(member, row.Active, row.High)
                : new WorkloadEntry(member, 0, 0))
            .Append(active.FirstOrDefault(a => a.Assignee is null) is { } unassigned
                ? new WorkloadEntry(null, unassigned.Active, unassigned.High)
                : new WorkloadEntry(null, 0, 0))
            .OrderByDescending(w => w.Active)
            .ThenBy(w => w.Assignee is null ? 1 : 0)
            .ThenBy(w => w.Assignee, StringComparer.Ordinal)
            .ToList();

        return new DashboardSummary(
            new StatusCounts(
                CountOf(TicketStatus.Open),
                CountOf(TicketStatus.InProgress),
                CountOf(TicketStatus.Resolved),
                CountOf(TicketStatus.Closed)),
            byStatus.Values.Sum(),
            unreviewed,
            overdue,
            highOpen,
            unassignedOpen,
            workload);
    }
}
