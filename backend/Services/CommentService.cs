using Microsoft.EntityFrameworkCore;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Errors;
using SupportDashboard.Api.Infrastructure;

namespace SupportDashboard.Api.Services;

public interface ICommentService
{
    Task<IReadOnlyList<CommentResponse>> ListAsync(int ticketId, CancellationToken ct);
    Task<CommentResponse> GetAsync(int ticketId, int id, CancellationToken ct);
    Task<CommentResponse> AddAsync(int ticketId, AddCommentRequest request, CancellationToken ct);
    Task<IReadOnlyList<ActivityItem>> ActivityAsync(int ticketId, CancellationToken ct);
}

public sealed class CommentService(SupportDbContext db, ICurrentUser currentUser, TimeProvider time) : ICommentService
{
    public async Task<IReadOnlyList<CommentResponse>> ListAsync(int ticketId, CancellationToken ct)
    {
        await EnsureTicketExistsAsync(ticketId, ct);

        return await db.Comments.AsNoTracking()
            .Where(c => c.TicketId == ticketId)
            .OrderBy(c => c.CreatedAt).ThenBy(c => c.Id)
            .Select(c => new CommentResponse(c.Id, c.TicketId, c.Author, c.Text, c.CreatedAt))
            .ToListAsync(ct);
    }

    public async Task<CommentResponse> GetAsync(int ticketId, int id, CancellationToken ct) =>
        await db.Comments.AsNoTracking()
            .Where(c => c.TicketId == ticketId && c.Id == id)
            .Select(c => new CommentResponse(c.Id, c.TicketId, c.Author, c.Text, c.CreatedAt))
            .SingleOrDefaultAsync(ct)
        ?? throw new NotFoundException($"Comment {id} was not found on ticket {ticketId}.");

    public async Task<CommentResponse> AddAsync(int ticketId, AddCommentRequest request, CancellationToken ct)
    {
        var text = request.Text?.Trim() ?? string.Empty;
        if (text.Length is 0 or > AddCommentRequest.TextMax)
        {
            throw new RequestValidationException("text", AddCommentRequest.TextMessage);
        }

        var now = time.GetUtcNow().UtcDateTime;
        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        // A comment is activity on the ticket and, if it is the first, its response to the customer.
        // The version is deliberately not bumped: a comment must not make someone else's open edit form stale.
        // The ticket is updated directly rather than loaded and saved, because saving a loaded ticket checks
        // its version, and an edit saved by someone else in between would then fail the comment with a 409.
        var touched = await db.Tickets.Where(t => t.Id == ticketId).ExecuteUpdateAsync(s => s
            .SetProperty(t => t.UpdatedAt, now)
            .SetProperty(t => t.FirstResponseAt, t => t.FirstResponseAt ?? now), ct);
        if (touched == 0)
        {
            throw new NotFoundException($"Ticket {ticketId} was not found.");
        }

        var comment = new Comment { TicketId = ticketId, Author = currentUser.Name, Text = text, CreatedAt = now };
        db.Comments.Add(comment);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return new CommentResponse(comment.Id, ticketId, comment.Author, comment.Text, comment.CreatedAt);
    }

    public async Task<IReadOnlyList<ActivityItem>> ActivityAsync(int ticketId, CancellationToken ct)
    {
        await EnsureTicketExistsAsync(ticketId, ct);

        var comments = await db.Comments.AsNoTracking()
            .Where(c => c.TicketId == ticketId)
            .Select(c => new ActivityItem(ActivityKinds.Comment, c.Id, c.Author, c.CreatedAt, c.Text, null, null, null))
            .ToListAsync(ct);

        var changes = await db.TicketEvents.AsNoTracking()
            .Where(e => e.TicketId == ticketId)
            .Select(e => new ActivityItem(ActivityKinds.Change, e.Id, e.Actor, e.CreatedAt, null, e.Field, e.FromValue, e.ToValue))
            .ToListAsync(ct);

        // Oldest first; at the same instant a change sorts before a comment (e.g. "created" before the first note).
        return changes.Concat(comments)
            .OrderBy(i => i.CreatedAt)
            .ThenBy(i => i.Kind == ActivityKinds.Change ? 0 : 1)
            .ThenBy(i => i.Id)
            .ToList();
    }

    private async Task EnsureTicketExistsAsync(int ticketId, CancellationToken ct)
    {
        if (!await db.Tickets.AnyAsync(t => t.Id == ticketId, ct))
        {
            throw new NotFoundException($"Ticket {ticketId} was not found.");
        }
    }
}
