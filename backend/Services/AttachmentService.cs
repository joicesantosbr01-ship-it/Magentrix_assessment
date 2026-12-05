using Microsoft.EntityFrameworkCore;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Errors;
using SupportDashboard.Api.Infrastructure;

namespace SupportDashboard.Api.Services;

public sealed record AttachmentFile(string FileName, string ContentType, byte[] Content);

public interface IAttachmentService
{
    Task<IReadOnlyList<AttachmentResponse>> ListAsync(int ticketId, CancellationToken ct);
    Task<AttachmentResponse> AddAsync(int ticketId, IFormFile? file, CancellationToken ct);
    Task<AttachmentFile> DownloadAsync(int ticketId, int attachmentId, CancellationToken ct);
    Task DeleteAsync(int ticketId, int attachmentId, CancellationToken ct);
}

/// <summary>
/// Files on a ticket. Adding or removing one is activity on the ticket: it is recorded in the timeline
/// and moves "last updated", but, like a comment, it does not bump the version, so it never makes
/// someone's open edit stale.
/// </summary>
public sealed class AttachmentService(SupportDbContext db, ActivityRecorder activity, ICurrentUser user, TimeProvider time)
    : IAttachmentService
{
    public async Task<IReadOnlyList<AttachmentResponse>> ListAsync(int ticketId, CancellationToken ct)
    {
        if (!await db.Tickets.AnyAsync(t => t.Id == ticketId, ct))
        {
            throw TicketNotFound(ticketId);
        }

        return await Project(db.Attachments.AsNoTracking()
                .Where(a => a.TicketId == ticketId)
                .OrderBy(a => a.CreatedAt).ThenBy(a => a.Id))
            .ToListAsync(ct);
    }

    public async Task<AttachmentResponse> AddAsync(int ticketId, IFormFile? file, CancellationToken ct)
    {
        if (file is null)
        {
            throw new RequestValidationException("file", AttachmentRules.MissingMessage);
        }

        // Only the last part of the name: a client may send a full path.
        var fileName = Path.GetFileName(file.FileName ?? string.Empty).Trim();
        if (fileName.Length == 0 || !AttachmentRules.ContentTypes.TryGetValue(Path.GetExtension(fileName), out var contentType))
        {
            throw new RequestValidationException("file", AttachmentRules.TypeMessage);
        }

        // Bidirectional controls such as the right-to-left override can make a name show a fake extension.
        // Other format characters stay allowed: Persian needs the zero-width non-joiner, emoji the joiner.
        if (fileName.Length > AttachmentRules.FileNameMax || fileName.Any(c => char.IsControl(c) || IsBidiControl(c)))
        {
            throw new RequestValidationException("file", AttachmentRules.NameMessage);
        }

        if (file.Length == 0)
        {
            throw new RequestValidationException("file", AttachmentRules.EmptyMessage);
        }

        if (file.Length > AttachmentRules.MaxBytes)
        {
            throw new RequestValidationException("file", AttachmentRules.TooLargeMessage);
        }

        using var buffer = new MemoryStream((int)file.Length);
        await file.CopyToAsync(buffer, ct);

        var now = time.GetUtcNow().UtcDateTime;
        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        // Touching the ticket first takes SQLite's write lock, so the count below cannot be overtaken by a
        // simultaneous upload. It is a direct update, not a saved entity, so a concurrent edit of the ticket
        // (which bumps its version) does not turn the upload into a 409.
        if (await TouchTicketAsync(ticketId, now, ct) == 0)
        {
            throw TicketNotFound(ticketId);
        }

        if (await db.Attachments.CountAsync(a => a.TicketId == ticketId, ct) >= AttachmentRules.MaxPerTicket)
        {
            throw new ConflictException(
                $"A ticket can have up to {AttachmentRules.MaxPerTicket} files. Remove one before adding another.", "Too many files");
        }

        var attachment = new Attachment
        {
            TicketId = ticketId,
            FileName = fileName,
            ContentType = contentType,
            Size = file.Length,
            Content = buffer.ToArray(),
            UploadedBy = user.Name,
            CreatedAt = now,
        };
        db.Attachments.Add(attachment);
        db.TicketEvents.Add(activity.ChangeEvent(ticketId, TicketFields.Attachment, null, fileName, now));

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return ToResponse(attachment);
    }

    public async Task<AttachmentFile> DownloadAsync(int ticketId, int attachmentId, CancellationToken ct) =>
        await db.Attachments.AsNoTracking()
            .Where(a => a.Id == attachmentId && a.TicketId == ticketId)
            .Select(a => new AttachmentFile(a.FileName, a.ContentType, a.Content))
            .SingleOrDefaultAsync(ct)
        ?? throw AttachmentNotFound(attachmentId);

    public async Task DeleteAsync(int ticketId, int attachmentId, CancellationToken ct)
    {
        var now = time.GetUtcNow().UtcDateTime;
        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        // The content is not needed to delete the row, so it is not loaded.
        var found = await db.Attachments.AsNoTracking()
            .Where(a => a.Id == attachmentId && a.TicketId == ticketId)
            .Select(a => new { a.FileName })
            .SingleOrDefaultAsync(ct)
            ?? throw AttachmentNotFound(attachmentId);

        await db.Attachments.Where(a => a.Id == attachmentId).ExecuteDeleteAsync(ct);
        await TouchTicketAsync(ticketId, now, ct);
        db.TicketEvents.Add(activity.ChangeEvent(ticketId, TicketFields.Attachment, found.FileName, null, now));
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    /// <summary>Moves "last updated" without the version check; returns 0 when the ticket does not exist.</summary>
    private Task<int> TouchTicketAsync(int ticketId, DateTime now, CancellationToken ct) =>
        db.Tickets.Where(t => t.Id == ticketId).ExecuteUpdateAsync(s => s.SetProperty(t => t.UpdatedAt, now), ct);

    private static IQueryable<AttachmentResponse> Project(IQueryable<Attachment> attachments) =>
        attachments.Select(a => new AttachmentResponse(
            a.Id, a.TicketId, a.FileName, a.ContentType, a.Size, a.ContentType.StartsWith("image/"), a.UploadedBy, a.CreatedAt));

    private static AttachmentResponse ToResponse(Attachment a) =>
        new(a.Id, a.TicketId, a.FileName, a.ContentType, a.Size, a.ContentType.StartsWith("image/"), a.UploadedBy, a.CreatedAt);

    /// <summary>ALM, LRM, RLM, the embeddings and overrides (U+202A-202E) and the isolates (U+2066-2069).</summary>
    private static bool IsBidiControl(char c) =>
        c is '\u061C' or '\u200E' or '\u200F' or (>= '\u202A' and <= '\u202E') or (>= '\u2066' and <= '\u2069');

    private static NotFoundException TicketNotFound(int id) => new($"Ticket {id} was not found.");
    private static NotFoundException AttachmentNotFound(int id) => new($"File {id} was not found on this ticket.");
}
