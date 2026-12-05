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

        if (fileName.Length > AttachmentRules.FileNameMax || fileName.Any(char.IsControl))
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

        var ticket = await db.Tickets.SingleOrDefaultAsync(t => t.Id == ticketId, ct) ?? throw TicketNotFound(ticketId);
        if (await db.Attachments.CountAsync(a => a.TicketId == ticketId, ct) >= AttachmentRules.MaxPerTicket)
        {
            throw new ConflictException(
                $"A ticket can have up to {AttachmentRules.MaxPerTicket} files. Remove one before adding another.", "Too many files");
        }

        using var buffer = new MemoryStream((int)file.Length);
        await file.CopyToAsync(buffer, ct);

        var now = time.GetUtcNow().UtcDateTime;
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
        activity.RecordChange(ticket, TicketFields.Attachment, null, fileName, now);
        ticket.UpdatedAt = now;

        await db.SaveChangesAsync(ct);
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
        // The content is not needed to delete the row, so it is not loaded.
        var found = await db.Attachments.AsNoTracking()
            .Where(a => a.Id == attachmentId && a.TicketId == ticketId)
            .Select(a => new { a.FileName })
            .SingleOrDefaultAsync(ct)
            ?? throw AttachmentNotFound(attachmentId);

        var ticket = await db.Tickets.SingleAsync(t => t.Id == ticketId, ct);
        var now = time.GetUtcNow().UtcDateTime;
        activity.RecordChange(ticket, TicketFields.Attachment, found.FileName, null, now);
        ticket.UpdatedAt = now;

        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await db.Attachments.Where(a => a.Id == attachmentId).ExecuteDeleteAsync(ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    private static IQueryable<AttachmentResponse> Project(IQueryable<Attachment> attachments) =>
        attachments.Select(a => new AttachmentResponse(
            a.Id, a.TicketId, a.FileName, a.ContentType, a.Size, a.ContentType.StartsWith("image/"), a.UploadedBy, a.CreatedAt));

    private static AttachmentResponse ToResponse(Attachment a) =>
        new(a.Id, a.TicketId, a.FileName, a.ContentType, a.Size, a.ContentType.StartsWith("image/"), a.UploadedBy, a.CreatedAt);

    private static NotFoundException TicketNotFound(int id) => new($"Ticket {id} was not found.");
    private static NotFoundException AttachmentNotFound(int id) => new($"File {id} was not found on this ticket.");
}
