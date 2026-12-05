namespace SupportDashboard.Api.Domain;

/// <summary>
/// A file added to a ticket. The bytes live in the same row so that a ticket and its files are deleted
/// together; lists never select <see cref="Content"/>.
/// </summary>
public class Attachment
{
    public int Id { get; set; }
    public int TicketId { get; set; }
    public Ticket? Ticket { get; set; }

    public string FileName { get; set; } = string.Empty;

    /// <summary>Decided by the server from the file extension, never taken from the upload.</summary>
    public string ContentType { get; set; } = string.Empty;
    public long Size { get; set; }
    public byte[] Content { get; set; } = [];

    public string UploadedBy { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}
