namespace SupportDashboard.Api.Contracts;

/// <summary>Limits and the file types a ticket accepts; shared with the validation messages.</summary>
public static class AttachmentRules
{
    public const long MaxBytes = 5 * 1024 * 1024;
    public const int MaxPerTicket = 10;
    public const int FileNameMax = 150;

    /// <summary>
    /// Extension to the content type the file is served with. Anything a browser could run as a page
    /// or script (html, svg, js) is left out on purpose.
    /// </summary>
    public static readonly IReadOnlyDictionary<string, string> ContentTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        [".png"] = "image/png",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".gif"] = "image/gif",
        [".webp"] = "image/webp",
        [".pdf"] = "application/pdf",
        [".txt"] = "text/plain",
        [".log"] = "text/plain",
        [".csv"] = "text/csv",
        [".md"] = "text/markdown",
        [".json"] = "application/json",
        [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        [".xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        [".zip"] = "application/zip",
    };

    public const string MissingMessage = "Choose a file to attach.";
    public const string EmptyMessage = "The file is empty.";
    public const string TooLargeMessage = "The file is larger than 5 MB.";
    public const string TypeMessage = "This file type is not accepted. Use an image, PDF, text, CSV, JSON, Word, Excel or ZIP file.";
    public const string NameMessage = "The file name is too long (up to 150 characters) or has characters that are not allowed.";
}

public sealed record AttachmentResponse(
    int Id,
    int TicketId,
    string FileName,
    string ContentType,
    long Size,
    bool IsImage,
    string UploadedBy,
    DateTime CreatedAt);
