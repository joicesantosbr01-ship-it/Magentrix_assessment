using System.Globalization;
using Microsoft.EntityFrameworkCore;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Errors;

namespace SupportDashboard.Api.Services;

public interface ISprintService
{
    Task<IReadOnlyList<SprintResponse>> ListAsync(string projectKey, CancellationToken ct);
    Task<SprintResponse> CreateAsync(string projectKey, CreateSprintRequest request, CancellationToken ct);
    Task<SprintResponse> UpdateAsync(int id, UpdateSprintRequest request, CancellationToken ct);
    Task<SprintResponse> StartAsync(int id, StartSprintRequest request, CancellationToken ct);
    Task<CompleteSprintResponse> CompleteAsync(int id, CompleteSprintRequest request, CancellationToken ct);
    Task DeleteAsync(int id, CancellationToken ct);
    Task<SprintBurndownResponse> BurndownAsync(int id, string? timeZone, CancellationToken ct);
}

/// <summary>
/// The sprint lifecycle: Planned -> Active -> Completed. State rules that a request breaks are 409s
/// (the request is valid, the sprint is just not in a state that allows it).
/// </summary>
public sealed class SprintService(SupportDbContext db, ActivityRecorder activity, TimeProvider time) : ISprintService
{
    public const string Backlog = "Backlog";
    private const string RuleTitle = "Not possible for this sprint";

    private DateTime Now => time.GetUtcNow().UtcDateTime;

    public async Task<IReadOnlyList<SprintResponse>> ListAsync(string projectKey, CancellationToken ct)
    {
        var project = await FindProjectAsync(projectKey, ct);
        var sprints = await ToResponse(db.Sprints.AsNoTracking().Where(s => s.ProjectId == project.Id)).ToListAsync(ct);

        // Active first, then planned in the order they were created, then completed with the latest on top.
        return sprints
            .OrderBy(s => s.State switch { SprintState.Active => 0, SprintState.Planned => 1, _ => 2 })
            .ThenByDescending(s => s.State == SprintState.Completed ? s.CompletedAt : null)
            .ThenBy(s => s.CreatedAt)
            .ThenBy(s => s.Id)
            .ToList();
    }

    public async Task<SprintResponse> CreateAsync(string projectKey, CreateSprintRequest request, CancellationToken ct)
    {
        var project = await FindProjectAsync(projectKey, ct);

        var name = request.Name?.Trim();
        if (string.IsNullOrEmpty(name))
        {
            name = await DefaultNameAsync(project.Id, ct);
        }

        var sprint = new Sprint
        {
            ProjectId = project.Id,
            Name = ValidName(name),
            Goal = ValidGoal(request.Goal),
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            State = SprintState.Planned,
            CreatedAt = Now,
        };
        EnsureValidDates(sprint.StartDate, sprint.EndDate);

        db.Sprints.Add(sprint);
        await db.SaveChangesAsync(ct);
        return await GetAsync(sprint.Id, ct);
    }

    public async Task<SprintResponse> UpdateAsync(int id, UpdateSprintRequest request, CancellationToken ct)
    {
        var sprint = await FindAsync(id, ct);
        if (sprint.State == SprintState.Completed)
        {
            throw new ConflictException($"{sprint.Name} is completed and can no longer be edited.", RuleTitle);
        }

        if (request.Name is not null)
        {
            sprint.Name = ValidName(request.Name.Trim());
        }

        if (request.Goal is not null)
        {
            sprint.Goal = ValidGoal(request.Goal);
        }

        sprint.StartDate = request.StartDate ?? (request.ClearStartDate ? null : sprint.StartDate);
        sprint.EndDate = request.EndDate ?? (request.ClearEndDate ? null : sprint.EndDate);
        if (sprint.State == SprintState.Active && (sprint.StartDate is null || sprint.EndDate is null))
        {
            throw new RequestValidationException(sprint.StartDate is null ? "startDate" : "endDate", SprintRules.ActiveDatesMessage);
        }
        EnsureValidDates(sprint.StartDate, sprint.EndDate);

        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<SprintResponse> StartAsync(int id, StartSprintRequest request, CancellationToken ct)
    {
        var sprint = await FindAsync(id, ct);
        if (sprint.State != SprintState.Planned)
        {
            throw new ConflictException($"{sprint.Name} has already been started.", RuleTitle);
        }

        if (!await db.Tickets.AnyAsync(t => t.SprintId == id, ct))
        {
            throw new ConflictException($"{sprint.Name} has no tickets. Add at least one before starting it.", RuleTitle);
        }

        var running = await db.Sprints.AsNoTracking()
            .Where(s => s.ProjectId == sprint.ProjectId && s.State == SprintState.Active)
            .Select(s => s.Name)
            .FirstOrDefaultAsync(ct);
        if (running is not null)
        {
            throw new ConflictException($"{running} is still active. Complete it before starting another sprint.", RuleTitle);
        }

        var today = DateOnly.FromDateTime(Now);
        sprint.StartDate = request.StartDate ?? sprint.StartDate ?? today;
        // Checked before the default end is worked out from it, so an absurd start is a 400 rather than an overflow.
        EnsureValidDates(sprint.StartDate, null);
        sprint.EndDate = request.EndDate ?? sprint.EndDate ?? sprint.StartDate.Value.AddDays(SprintRules.DefaultLengthDays);
        EnsureValidDates(sprint.StartDate, sprint.EndDate);
        sprint.State = SprintState.Active;

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // The unique index caught another sprint being started at the same moment.
            throw new ConflictException("Another sprint was started at the same time. Reload and try again.", RuleTitle);
        }

        return await GetAsync(id, ct);
    }

    public async Task<CompleteSprintResponse> CompleteAsync(int id, CompleteSprintRequest request, CancellationToken ct)
    {
        var sprint = await FindAsync(id, ct);
        if (sprint.State != SprintState.Active)
        {
            throw new ConflictException($"{sprint.Name} is not the active sprint.", RuleTitle);
        }

        Sprint? target = null;
        if (request.MoveOpenToSprintId is { } targetId)
        {
            target = await db.Sprints.SingleOrDefaultAsync(s => s.Id == targetId, ct);
            if (target is null || target.ProjectId != sprint.ProjectId || target.State != SprintState.Planned)
            {
                throw new RequestValidationException(
                    "moveOpenToSprintId", "Choose the backlog or a planned sprint of the same project.");
            }
        }

        var now = Now;
        var unfinished = await db.Tickets
            .Where(t => t.SprintId == id && (t.Status == TicketStatus.Open || t.Status == TicketStatus.InProgress))
            .ToListAsync(ct);

        foreach (var ticket in unfinished)
        {
            MoveTicket(ticket, sprint.Name, target, now);
        }

        sprint.State = SprintState.Completed;
        sprint.CompletedAt = now;

        // One SaveChanges is one transaction: the sprint closes and every ticket moves, or nothing does.
        await db.SaveChangesAsync(ct);

        return new CompleteSprintResponse(await GetAsync(id, ct), unfinished.Count, target?.Name ?? Backlog);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        var sprint = await FindAsync(id, ct);
        if (sprint.State != SprintState.Planned)
        {
            throw new ConflictException($"Only planned sprints can be deleted; {sprint.Name} has been started.", RuleTitle);
        }

        var now = Now;
        var tickets = await db.Tickets.Where(t => t.SprintId == id).ToListAsync(ct);
        foreach (var ticket in tickets)
        {
            MoveTicket(ticket, sprint.Name, target: null, now);
        }

        db.Sprints.Remove(sprint);
        await db.SaveChangesAsync(ct);
    }

    public async Task<SprintBurndownResponse> BurndownAsync(int id, string? timeZone, CancellationToken ct)
    {
        var zone = ResolveTimeZone(timeZone);
        var sprint = await db.Sprints.AsNoTracking().SingleOrDefaultAsync(s => s.Id == id, ct)
            ?? throw new NotFoundException($"Sprint {id} was not found.");
        if (sprint.State == SprintState.Planned || sprint.StartDate is not { } start || sprint.EndDate is not { } end)
        {
            throw new ConflictException($"{sprint.Name} has not been started, so it has no progress yet.", RuleTitle);
        }

        var tickets = await db.Tickets.AsNoTracking()
            .Where(t => t.SprintId == id)
            .Select(t => new
            {
                t.StoryPoints,
                Moves = t.Events.Where(e => e.Field == TicketFields.Status)
                    .OrderBy(e => e.CreatedAt).ThenBy(e => e.Id)
                    .Select(e => new { e.CreatedAt, e.ToValue })
                    .ToList(),
            })
            .ToListAsync(ct);

        var now = Now;
        // A sprint that runs past its end date keeps burning down on its last day: until now while it is active,
        // or until it was completed.
        var until = sprint.State == SprintState.Completed && sprint.CompletedAt is { } completedAt ? completedAt : now;
        var length = end.DayNumber - start.DayNumber + 1;
        var days = new List<BurndownDay>(length + 1);

        // Sprint dates are calendar days of the viewer: a day starts at midnight in their time zone, not in UTC.
        DateTime MidnightUtc(int offset) => LocalMidnightToUtc(start.AddDays(offset), zone);

        for (var day = 0; day <= length; day++)
        {
            var boundary = MidnightUtc(day);
            var date = start.AddDays(Math.Max(0, day - 1));

            // A day that has not begun has no value yet; the running day shows where things stand now.
            if (day > 0 && MidnightUtc(day - 1) > now || day == 0 && boundary > now)
            {
                days.Add(new BurndownDay(day, date, null, null));
                continue;
            }

            var at = boundary < now ? boundary : now;
            if (day == length && until > at)
            {
                at = until;
            }

            var open = tickets.Where(t =>
            {
                // The ticket's status at that moment: its last move up to then, or Open before any move.
                var last = t.Moves.LastOrDefault(m => m.CreatedAt <= at);
                return last is null || last.ToValue is not (nameof(TicketStatus.Resolved) or nameof(TicketStatus.Closed));
            }).ToList();
            days.Add(new BurndownDay(day, date, open.Sum(t => t.StoryPoints ?? 0), open.Count));
        }

        return new SprintBurndownResponse(
            sprint.Id, sprint.Name, start, end,
            tickets.Count, tickets.Sum(t => t.StoryPoints ?? 0), tickets.Count(t => t.StoryPoints is null), days);
    }

    /// <summary>
    /// An IANA (or Windows) time zone id; none means UTC. So does an id this server does not know (a browser that
    /// cannot tell its zone reports "Etc/Unknown"): a chart a few hours off beats no chart at all.
    /// </summary>
    private static TimeZoneInfo ResolveTimeZone(string? timeZone)
    {
        if (string.IsNullOrWhiteSpace(timeZone))
        {
            return TimeZoneInfo.Utc;
        }

        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(timeZone.Trim());
        }
        catch (Exception e) when (e is TimeZoneNotFoundException or InvalidTimeZoneException or ArgumentException)
        {
            return TimeZoneInfo.Utc;
        }
    }

    private static DateTime LocalMidnightToUtc(DateOnly date, TimeZoneInfo zone)
    {
        var local = date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified);
        // Where a daylight-saving change skips midnight, the day starts at the first valid moment after it.
        while (zone.IsInvalidTime(local))
        {
            local = local.AddMinutes(30);
        }

        return TimeZoneInfo.ConvertTimeToUtc(local, zone);
    }

    /// <summary>A bulk move is still a change to each ticket: it is recorded and bumps the version like any other.</summary>
    private void MoveTicket(Ticket ticket, string fromName, Sprint? target, DateTime now)
    {
        activity.RecordSprintChange(ticket, fromName, target?.Name ?? Backlog, now);
        ticket.SprintId = target?.Id;
        ticket.UpdatedAt = now;
        ticket.Version++;
    }

    private async Task<Project> FindProjectAsync(string key, CancellationToken ct)
    {
        var normalized = key.Trim().ToUpperInvariant();
        return await db.Projects.AsNoTracking().SingleOrDefaultAsync(p => p.Key == normalized, ct)
            ?? throw new NotFoundException($"Project '{key}' was not found.");
    }

    private async Task<Sprint> FindAsync(int id, CancellationToken ct) =>
        await db.Sprints.SingleOrDefaultAsync(s => s.Id == id, ct)
        ?? throw new NotFoundException($"Sprint {id} was not found.");

    private async Task<SprintResponse> GetAsync(int id, CancellationToken ct) =>
        await ToResponse(db.Sprints.AsNoTracking().Where(s => s.Id == id)).SingleAsync(ct);

    private static IQueryable<SprintResponse> ToResponse(IQueryable<Sprint> sprints) =>
        sprints.Select(s => new SprintResponse(
            s.Id,
            s.Project!.Key,
            s.Name,
            s.Goal,
            s.StartDate,
            s.EndDate,
            s.State,
            s.Tickets.Count(),
            s.Tickets.Count(t => t.Status == TicketStatus.Resolved || t.Status == TicketStatus.Closed),
            s.Tickets.Sum(t => t.StoryPoints ?? 0),
            s.Tickets.Where(t => t.Status == TicketStatus.Resolved || t.Status == TicketStatus.Closed).Sum(t => t.StoryPoints ?? 0),
            s.CreatedAt,
            s.CompletedAt));

    private static string ValidName(string name) =>
        name.Length is > 0 and <= SprintRules.NameMax
            ? name
            : throw new RequestValidationException("name", SprintRules.NameMessage);

    private static string? ValidGoal(string? goal)
    {
        var trimmed = goal?.Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            return null;
        }

        return trimmed.Length <= SprintRules.GoalMax
            ? trimmed
            : throw new RequestValidationException("goal", SprintRules.GoalMessage);
    }

    /// <summary>
    /// "Sprint N" with N one more than the highest such number in the project (and never less than the count),
    /// so deleting a sprint never makes the next default name repeat an existing one.
    /// </summary>
    private async Task<string> DefaultNameAsync(int projectId, CancellationToken ct)
    {
        const string prefix = "Sprint ";
        var names = await db.Sprints.AsNoTracking().Where(s => s.ProjectId == projectId).Select(s => s.Name).ToListAsync(ct);
        var highest = names
            .Select(n => n.StartsWith(prefix, StringComparison.Ordinal) &&
                int.TryParse(n.AsSpan(prefix.Length), NumberStyles.None, CultureInfo.InvariantCulture, out var number) &&
                number < 1_000_000
                    ? number
                    : 0)
            .DefaultIfEmpty(0)
            .Max();
        return $"{prefix}{Math.Max(highest, names.Count) + 1}";
    }

    /// <summary>
    /// Dates must be in order, within <see cref="SprintRules.DateRangeYears"/> years of today, and at most
    /// <see cref="SprintRules.MaxLengthDays"/> days apart: far-off or endless sprints are typing mistakes, and the
    /// burndown has one entry per day.
    /// </summary>
    private void EnsureValidDates(DateOnly? start, DateOnly? end)
    {
        var today = DateOnly.FromDateTime(Now);
        var earliest = today.AddYears(-SprintRules.DateRangeYears);
        var latest = today.AddYears(SprintRules.DateRangeYears);

        if (start is { } s && (s < earliest || s > latest))
        {
            throw new RequestValidationException("startDate", SprintRules.DateRangeMessage);
        }

        if (end is { } e && (e < earliest || e > latest))
        {
            throw new RequestValidationException("endDate", SprintRules.DateRangeMessage);
        }

        if (start is { } from && end is { } to)
        {
            if (to <= from)
            {
                throw new RequestValidationException("endDate", SprintRules.EndDateMessage);
            }

            if (to.DayNumber - from.DayNumber > SprintRules.MaxLengthDays)
            {
                throw new RequestValidationException("endDate", SprintRules.LengthMessage);
            }
        }
    }
}
