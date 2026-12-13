using System.Text.Json.Serialization;

namespace SupportDashboard.Api.Contracts;

public sealed record CommentResponse(int Id, int TicketId, string Author, string Text, DateTime CreatedAt);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class AddCommentRequest
{
    public const int TextMax = 2000;
    public const string TextMessage = "Comment can't be empty (up to 2000 characters).";

    [TrimmedText(1, TextMax, Required = true, ErrorMessage = TextMessage)]
    public string? Text { get; init; }
}

public static class ActivityKinds
{
    public const string Comment = "comment";
    public const string Change = "change";
}

/// <summary>
/// One entry in a ticket's timeline: either a comment (Text set) or a field change (Field/From/To set).
/// Kind is "comment" or "change"; Field "created" marks the ticket's creation.
/// </summary>
public sealed record ActivityItem(
    string Kind,
    int Id,
    string Author,
    DateTime CreatedAt,
    string? Text = null,
    string? Field = null,
    string? From = null,
    string? To = null);
