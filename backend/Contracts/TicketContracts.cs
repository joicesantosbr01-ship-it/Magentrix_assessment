using System.Text.Json.Serialization;
using System.ComponentModel.DataAnnotations;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Services;

namespace SupportDashboard.Api.Contracts;

public sealed record TicketResponse(
    int Id,
    string Title,
    string Description,
    TicketStatus Status,
    TicketPriority Priority,
    string CustomerName,
    string CustomerEmail,
    string? Assignee,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    DateTime ResponseDueAt,
    DateTime? FirstResponseAt,
    ResponseState ResponseState,
    string ResponseLabel,
    bool IsUnreviewed,
    int Version,
    string ProjectKey,
    /// <summary>Project key + id, e.g. BILL-12. For display; the numeric id is what API paths use.</summary>
    string Key,
    TicketType Type,
    /// <summary>Lower case, sorted alphabetically.</summary>
    IReadOnlyList<string> Labels,
    int AttachmentCount);

public sealed record PagedResult<T>(IReadOnlyList<T> Items, int TotalCount, int Page, int PageSize);

/// <summary>Shared limits, so the API, its validation messages and the frontend agree.</summary>
public static class TicketRules
{
    public const int TitleMin = 3;
    public const int TitleMax = 120;
    public const int DescriptionMax = 5000;
    public const int CustomerNameMax = 100;
    public const int EmailMax = 254;
    public const int AssigneeMax = 100;
    public const int LabelMax = 24;
    public const int LabelsMax = 5;

    /// <summary>
    /// Requires a dot in the domain part ("jon@studiomoss" is rejected, unlike [EmailAddress]), and no character there
    /// that a mail link would read as more than an address.
    /// </summary>
    public const string EmailPattern = @"^[^@\s]+@[^@\s<>?&#=/\\,;]+\.[^@\s<>?&#=/\\,;]+$";

    public const string TitleMessage = "Title is required (3–120 characters).";
    public const string DescriptionMessage = "Description is required (up to 5000 characters).";
    public const string CustomerNameMessage = "Customer name is required (up to 100 characters).";
    public const string EmailMessage = "Enter a valid email address.";
    public const string LabelsMessage = "A ticket can have up to 5 labels of up to 24 letters, digits or hyphens each (a-z, 0-9, -).";

    /// <summary>
    /// One label as it is stored: lower case, with a hyphen for each run of whitespace, so "Mobile App"
    /// and "mobile-app" are the same label.
    /// </summary>
    public static string NormalizeLabel(string value) =>
        string.Join('-', value.Trim().ToLowerInvariant().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    /// <summary>
    /// Whether a normalized label can be stored: 1-24 ASCII lower-case letters, digits or hyphens, starting
    /// with a letter or digit. Kept to ASCII so the frontend (normalizeLabel in utils/validation.ts) applies
    /// exactly the same rule and a stored label can always be typed back into the filter.
    /// </summary>
    public static bool IsValidLabel(string label) =>
        label.Length is > 0 and <= LabelMax
        && (char.IsAsciiLetterLower(label[0]) || char.IsAsciiDigit(label[0]))
        && label.All(c => char.IsAsciiLetterLower(c) || char.IsAsciiDigit(c) || c == '-');
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class CreateTicketRequest
{
    /// <summary>The project the ticket belongs to. It cannot be changed afterwards.</summary>
    [Required(ErrorMessage = "A project is required.")]
    public string? ProjectKey { get; init; }

    // Lengths are checked after trimming, as the value is stored (see TrimmedTextAttribute).
    [TrimmedText(TicketRules.TitleMin, TicketRules.TitleMax, Required = true, ErrorMessage = TicketRules.TitleMessage)]
    public string? Title { get; init; }

    [TrimmedText(1, TicketRules.DescriptionMax, Required = true, ErrorMessage = TicketRules.DescriptionMessage)]
    public string? Description { get; init; }

    [TrimmedText(1, TicketRules.CustomerNameMax, Required = true, ErrorMessage = TicketRules.CustomerNameMessage)]
    public string? CustomerName { get; init; }

    [TrimmedText(1, TicketRules.EmailMax, Required = true, Pattern = TicketRules.EmailPattern, ErrorMessage = TicketRules.EmailMessage)]
    public string? CustomerEmail { get; init; }

    [Required(ErrorMessage = "Priority is required.")]
    [EnumDataType(typeof(TicketPriority))]
    public TicketPriority? Priority { get; init; }

    /// <summary>Optional; must be a member of the support team when given.</summary>
    [StringLength(TicketRules.AssigneeMax)]
    public string? Assignee { get; init; }

    /// <summary>Question when omitted.</summary>
    [EnumDataType(typeof(TicketType))]
    public TicketType? Type { get; init; }

    /// <summary>Optional labels; they are trimmed, lower-cased and de-duplicated.</summary>
    public List<string>? Labels { get; init; }
}

/// <summary>
/// Partial update: a null property means "leave unchanged". To unassign, send an empty string for Assignee;
/// to remove every label, send an empty Labels array.
/// Version is the version the client last saw; a mismatch is rejected with 409.
/// </summary>
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class UpdateTicketRequest
{
    [TrimmedText(TicketRules.TitleMin, TicketRules.TitleMax, ErrorMessage = TicketRules.TitleMessage)]
    public string? Title { get; init; }

    [TrimmedText(1, TicketRules.DescriptionMax, ErrorMessage = TicketRules.DescriptionMessage)]
    public string? Description { get; init; }

    [EnumDataType(typeof(TicketStatus))]
    public TicketStatus? Status { get; init; }

    [EnumDataType(typeof(TicketPriority))]
    public TicketPriority? Priority { get; init; }

    [StringLength(TicketRules.AssigneeMax)]
    public string? Assignee { get; init; }

    [TrimmedText(1, TicketRules.CustomerNameMax, ErrorMessage = TicketRules.CustomerNameMessage)]
    public string? CustomerName { get; init; }

    /// <summary>Can be changed but not cleared: an empty value is rejected like on create.</summary>
    [TrimmedText(1, TicketRules.EmailMax, Pattern = TicketRules.EmailPattern, ErrorMessage = TicketRules.EmailMessage)]
    public string? CustomerEmail { get; init; }

    [EnumDataType(typeof(TicketType))]
    public TicketType? Type { get; init; }

    /// <summary>The complete new set of labels (not a list of additions).</summary>
    public List<string>? Labels { get; init; }

    [Required(ErrorMessage = "Version is required.")]
    public int? Version { get; init; }

    /// <summary>
    /// True when this status change is the Undo of the caller's own move a moment ago (the board's Undo). The server
    /// then takes that move back instead of recording a second change, if it still can: it was the latest event,
    /// made by the same user within two minutes, and nothing else has happened since. Otherwise the request is an
    /// ordinary change. Without this flag a status change is always recorded.
    /// </summary>
    public bool Undo { get; init; }
}
