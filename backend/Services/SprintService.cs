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
    Task<SprintBurndownResponse> BurndownAsync(int id, CancellationToken ct);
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
            name = $"Sprint {await db.Sprints.CountAsync(s => s.ProjectId == project.Id, ct) + 1}";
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
        EnsureDatesInOrder(sprint.StartDate, sprint.EndDate);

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

        sprint.StartDate = request.StartDate ?? sprint.StartDate;
        sprint.EndDate = request.EndDate ?? sprint.EndDate;
        EnsureDatesInOrder(sprint.StartDate, sprint.EndDate);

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
        sprint.EndDate = request.EndDate ?? sprint.EndDate ?? sprint.StartDate.Value.AddDays(SprintRules.DefaultLengthDays);
        EnsureDatesInOrder(sprint.StartDate, sprint.EndDate);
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

    public async Task<SprintBurndownResponse> BurndownAsync(int id, CancellationToken ct)
    {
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
        var sprintStart = start.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var length = end.DayNumber - start.DayNumber + 1;
        var days = new List<BurndownDay>(length + 1);

        for (var day = 0; day <= length; day++)
        {
            var boundary = sprintStart.AddDays(day);
            var date = start.AddDays(Math.Max(0, day - 1));

            // A day that has not begun has no value yet; the running day shows where things stand now.
            if (day > 0 && boundary.AddDays(-1) > now || day == 0 && boundary > now)
            {
                days.Add(new BurndownDay(day, date, null, null));
                continue;
            }

            var at = boundary < now ? boundary : now;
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

    private static void EnsureDatesInOrder(DateOnly? start, DateOnly? end)
    {
        if (start is { } s && end is { } e && e <= s)
        {
            throw new RequestValidationException("endDate", SprintRules.EndDateMessage);
        }
    }
}
