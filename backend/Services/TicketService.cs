using Microsoft.EntityFrameworkCore;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Errors;
using SupportDashboard.Api.Infrastructure;

namespace SupportDashboard.Api.Services;

public interface ITicketService
{
    Task<PagedResult<TicketResponse>> ListAsync(TicketListQuery query, CancellationToken ct);
    Task<TicketResponse> GetAsync(int id, CancellationToken ct);
    Task<TicketResponse> CreateAsync(CreateTicketRequest request, CancellationToken ct);
    Task<TicketResponse> UpdateAsync(int id, UpdateTicketRequest request, CancellationToken ct);
    Task DeleteAsync(int id, CancellationToken ct);
}

public sealed class TicketService(
    SupportDbContext db, IProjectService projects, ActivityRecorder activity, ICurrentUser currentUser, TimeProvider time)
    : ITicketService
{
    private const string SprintRuleTitle = "Not possible for this sprint";

    /// <summary>How soon after a status move putting the ticket back counts as taking the move back (the board's Undo).</summary>
    public static readonly TimeSpan UndoWindow = TimeSpan.FromMinutes(2);

    private DateTime Now => time.GetUtcNow().UtcDateTime;

    public async Task<PagedResult<TicketResponse>> ListAsync(TicketListQuery query, CancellationToken ct)
    {
        var now = Now;
        var scoped = db.Tickets.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(query.Project))
        {
            var project = await projects.RequireAsync(query.Project, "project", ct);
            scoped = scoped.Where(t => t.ProjectId == project.Id);
        }

        if (!string.IsNullOrWhiteSpace(query.Sprint))
        {
            scoped = TicketQueries.InSprint(scoped, query.Sprint)
                ?? throw new RequestValidationException(
                    "sprint", $"'{query.Sprint}' is not a sprint id, 'active' or 'none'.");
        }

        var filtered = TicketQueries.Filter(scoped, query, now);
        var total = await filtered.CountAsync(ct);

        var rows = await TicketQueries.Project(TicketQueries.Sort(filtered, query, now))
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .ToListAsync(ct);

        var items = rows.Select(r => TicketMapper.ToResponse(r, now)).ToList();
        return new PagedResult<TicketResponse>(items, total, query.Page, query.PageSize);
    }

    public async Task<TicketResponse> GetAsync(int id, CancellationToken ct)
    {
        var row = await TicketQueries.Project(db.Tickets.AsNoTracking().Where(t => t.Id == id))
            .SingleOrDefaultAsync(ct)
            ?? throw TicketNotFound(id);

        return TicketMapper.ToResponse(row, Now);
    }

    public async Task<TicketResponse> CreateAsync(CreateTicketRequest request, CancellationToken ct)
    {
        var now = Now;
        var priority = request.Priority!.Value;
        var project = await projects.RequireAsync(request.ProjectKey, "projectKey", ct);
        var sprint = request.SprintId is > 0 ? await SprintForAsync(project.Id, request.SprintId.Value, ct) : null;
        var ticket = new Ticket
        {
            ProjectId = project.Id,
            SprintId = sprint?.Id,
            Title = Normalize.Title(request.Title),
            Description = Normalize.Description(request.Description),
            CustomerName = Normalize.CustomerName(request.CustomerName),
            CustomerEmail = Normalize.Email(request.CustomerEmail),
            Priority = priority,
            Assignee = Normalize.Assignee(request.Assignee),
            StoryPoints = request.StoryPoints,
            Type = request.Type ?? TicketType.Question,
            Labels = Normalize.Labels(request.Labels),
            Status = TicketStatus.Open,
            CreatedAt = now,
            UpdatedAt = now,
            ResponseDueAt = ResponseTargets.DueAt(now, priority),
            Version = 1,
        };
        activity.RecordCreated(ticket, now);

        db.Tickets.Add(ticket);
        await db.SaveChangesAsync(ct);

        return await GetAsync(ticket.Id, ct);
    }

    public async Task<TicketResponse> UpdateAsync(int id, UpdateTicketRequest request, CancellationToken ct)
    {
        var ticket = await db.Tickets.SingleOrDefaultAsync(t => t.Id == id, ct) ?? throw TicketNotFound(id);

        if (request.Version != ticket.Version)
        {
            throw new ConflictException(
                $"Ticket {id} is at version {ticket.Version}, but the update was based on version {request.Version}. Reload it and try again.");
        }

        var now = Now;
        var eventsBefore = ticket.Events.Count;
        var statusBefore = ticket.Status;
        var tookBackAMove = false;

        if (request.Title is not null)
        {
            var title = Normalize.Title(request.Title);
            activity.RecordChange(ticket, TicketFields.Title, ticket.Title, title, now);
            ticket.Title = title;
        }

        if (request.Description is not null)
        {
            var description = Normalize.Description(request.Description);
            activity.RecordChange(ticket, TicketFields.Description, ticket.Description, description, now);
            ticket.Description = description;
        }

        if (request.CustomerName is not null)
        {
            var name = Normalize.CustomerName(request.CustomerName);
            activity.RecordChange(ticket, TicketFields.CustomerName, ticket.CustomerName, name, now);
            ticket.CustomerName = name;
        }

        if (request.CustomerEmail is not null)
        {
            var email = Normalize.Email(request.CustomerEmail);
            activity.RecordChange(ticket, TicketFields.CustomerEmail, ticket.CustomerEmail, email, now);
            ticket.CustomerEmail = email;
        }

        if (request.Assignee is not null)
        {
            var assignee = Normalize.Assignee(request.Assignee);
            activity.RecordChange(ticket, TicketFields.Assignee, ticket.Assignee, assignee, now);
            ticket.Assignee = assignee;
        }

        if (request.Priority is { } priority && priority != ticket.Priority)
        {
            activity.RecordChange(ticket, TicketFields.Priority, ticket.Priority.ToString(), priority.ToString(), now);
            ticket.Priority = priority;
            ticket.ResponseDueAt = ResponseTargets.DueAt(ticket.CreatedAt, priority);
        }

        if (request.Status is { } status && status != ticket.Status)
        {
            if (await MoveTakenBackAsync(ticket, status, now, ct) is { } move)
            {
                // Putting a ticket straight back (Undo after a drag) cancels the move: it leaves no history, and a first
                // response that only this move recorded is withdrawn, so a misdrag never counts as answering the customer.
                db.TicketEvents.Remove(move);
                if (ticket.FirstResponseAt == move.CreatedAt)
                {
                    ticket.FirstResponseAt = null;
                }
                tookBackAMove = true;
            }
            else
            {
                activity.RecordChange(ticket, TicketFields.Status, ticket.Status.ToString(), status.ToString(), now);

                // Moving a ticket out of Open is a response to the customer.
                if (ticket.Status == TicketStatus.Open && ticket.FirstResponseAt is null)
                {
                    ticket.FirstResponseAt = now;
                }
            }
            ticket.Status = status;
        }

        if (request.Type is { } type && type != ticket.Type)
        {
            activity.RecordChange(ticket, TicketFields.Type, ticket.Type.ToString(), type.ToString(), now);
            ticket.Type = type;
        }

        if (request.Labels is not null)
        {
            var labels = Normalize.Labels(request.Labels);
            if (!labels.SequenceEqual(ticket.Labels))
            {
                activity.RecordChange(ticket, TicketFields.Labels, JoinLabels(ticket.Labels), JoinLabels(labels), now);
                ticket.Labels = labels;
            }
        }

        if (request.StoryPoints is { } requestedPoints)
        {
            int? points = requestedPoints == 0 ? null : requestedPoints;
            activity.RecordChange(ticket, TicketFields.StoryPoints, ticket.StoryPoints?.ToString(), points?.ToString(), now);
            ticket.StoryPoints = points;
        }

        await ApplySprintAsync(ticket, request.SprintId, statusChanged: ticket.Status != statusBefore, now, ct);

        if (ticket.Events.Count > eventsBefore || tookBackAMove)
        {
            ticket.UpdatedAt = now;
            ticket.Version++;
            // Throws DbUpdateConcurrencyException if someone saved between our read and this write; mapped to 409.
            await db.SaveChangesAsync(ct);
        }

        return await GetAsync(id, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        var deleted = await db.Tickets.Where(t => t.Id == id).ExecuteDeleteAsync(ct);
        if (deleted == 0)
        {
            throw TicketNotFound(id);
        }
    }

    /// <summary>
    /// Moves the ticket to the requested sprint (0 = backlog). A completed sprint keeps its done tickets: they cannot be
    /// moved out. A ticket reopened there is unfinished work again, and unfinished work never stays in a completed
    /// sprint (completing one moves it out too), so it goes to the backlog unless the request names another sprint.
    /// </summary>
    private async Task ApplySprintAsync(Ticket ticket, int? requested, bool statusChanged, DateTime now, CancellationToken ct)
    {
        if (requested is null && !statusChanged)
        {
            return;
        }

        var current = ticket.SprintId is { } currentId
            ? await db.Sprints.AsNoTracking().Where(s => s.Id == currentId).Select(s => new { s.Name, s.State }).SingleAsync(ct)
            : null;
        var inCompletedSprint = current?.State == SprintState.Completed;

        int? targetId = requested is { } r ? (r == 0 ? null : r) : ticket.SprintId;
        if (inCompletedSprint && ResponseTargets.IsActive(ticket.Status) && targetId == ticket.SprintId)
        {
            targetId = null;
        }

        if (targetId == ticket.SprintId)
        {
            return;
        }

        if (inCompletedSprint && !ResponseTargets.IsActive(ticket.Status))
        {
            throw new ConflictException($"{current!.Name} is completed, so its done tickets stay in it.", SprintRuleTitle);
        }

        var target = targetId is { } id ? await SprintForAsync(ticket.ProjectId, id, ct) : null;
        activity.RecordSprintChange(ticket, current?.Name ?? SprintService.Backlog, target?.Name ?? SprintService.Backlog, now);
        ticket.SprintId = target?.Id;
    }

    /// <summary>
    /// The status move that putting the ticket back to <paramref name="status"/> takes back: the ticket's latest change,
    /// when it moved the ticket from that status to its current one, was made by the same person within
    /// <see cref="UndoWindow"/>, and nothing else (not even a comment) has happened since. Null otherwise.
    /// </summary>
    private async Task<TicketEvent?> MoveTakenBackAsync(Ticket ticket, TicketStatus status, DateTime now, CancellationToken ct)
    {
        var last = await db.TicketEvents
            .Where(e => e.TicketId == ticket.Id)
            .OrderByDescending(e => e.CreatedAt).ThenByDescending(e => e.Id)
            .FirstOrDefaultAsync(ct);

        var takesItBack = last is not null &&
            last.Field == TicketFields.Status &&
            last.FromValue == status.ToString() &&
            last.ToValue == ticket.Status.ToString() &&
            last.Actor == currentUser.Name &&
            now - last.CreatedAt <= UndoWindow;
        if (!takesItBack)
        {
            return null;
        }

        var commentedSince = await db.Comments.AnyAsync(c => c.TicketId == ticket.Id && c.CreatedAt >= last!.CreatedAt, ct);
        return commentedSince ? null : last;
    }

    /// <summary>A ticket can only go into a planned or active sprint of its own project.</summary>
    private async Task<Sprint> SprintForAsync(int projectId, int sprintId, CancellationToken ct)
    {
        var sprint = await db.Sprints.AsNoTracking().SingleOrDefaultAsync(s => s.Id == sprintId, ct);
        if (sprint is null || sprint.ProjectId != projectId)
        {
            throw new RequestValidationException("sprintId", "That sprint does not belong to this ticket's project.");
        }

        if (sprint.State == SprintState.Completed)
        {
            throw new ConflictException(
                $"{sprint.Name} is completed, so tickets can no longer be added to it.", SprintRuleTitle);
        }

        return sprint;
    }

    private static string? JoinLabels(List<string> labels) => labels.Count == 0 ? null : string.Join(", ", labels);

    private static NotFoundException TicketNotFound(int id) => new($"Ticket {id} was not found.");

    /// <summary>Trims input and enforces the rules that attributes cannot (e.g. whitespace-only titles).</summary>
    private static class Normalize
    {
        public static string Title(string? value)
        {
            var title = value?.Trim() ?? string.Empty;
            return title.Length is >= TicketRules.TitleMin and <= TicketRules.TitleMax
                ? title
                : throw new RequestValidationException("title", TicketRules.TitleMessage);
        }

        public static string Description(string? value)
        {
            var description = value?.Trim() ?? string.Empty;
            return description.Length is > 0 and <= TicketRules.DescriptionMax
                ? description
                : throw new RequestValidationException("description", TicketRules.DescriptionMessage);
        }

        public static string CustomerName(string? value)
        {
            var name = value?.Trim() ?? string.Empty;
            return name.Length is > 0 and <= TicketRules.CustomerNameMax
                ? name
                : throw new RequestValidationException("customerName", TicketRules.CustomerNameMessage);
        }

        public static string Email(string? value) => value?.Trim() ?? string.Empty;

        /// <summary>
        /// Labels are lower case with hyphens for spaces, de-duplicated and sorted, so "Mobile App" and
        /// "mobile-app" are the same label and the order never depends on who typed first.
        /// </summary>
        public static List<string> Labels(IEnumerable<string>? values)
        {
            var labels = (values ?? [])
                .Select(v => TicketRules.NormalizeLabel(v ?? string.Empty))
                .Where(v => v.Length > 0)
                .Distinct()
                .Order(StringComparer.Ordinal)
                .ToList();

            var valid = labels.Count <= TicketRules.LabelsMax && labels.All(TicketRules.IsValidLabel);
            return valid ? labels : throw new RequestValidationException("labels", TicketRules.LabelsMessage);
        }

        /// <summary>Empty means unassigned; anything else must be a team member.</summary>
        public static string? Assignee(string? value)
        {
            var assignee = value?.Trim();
            if (string.IsNullOrEmpty(assignee))
            {
                return null;
            }

            return Team.IsMember(assignee)
                ? assignee
                : throw new RequestValidationException("assignee", $"'{assignee}' is not a member of the support team.");
        }
    }
}
