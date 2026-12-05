namespace SupportDashboard.Api.Domain;

/// <summary>One recorded change to a ticket (or its creation), shown in the activity timeline.</summary>
public class TicketEvent
{
    public int Id { get; set; }
    public int TicketId { get; set; }
    public Ticket? Ticket { get; set; }

    /// <summary>One of <see cref="TicketFields"/>.</summary>
    public string Field { get; set; } = string.Empty;
    public string? FromValue { get; set; }
    public string? ToValue { get; set; }
    public string Actor { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public static class TicketFields
{
    public const string Created = "created";
    public const string Title = "title";
    public const string Description = "description";
    public const string Status = "status";
    public const string Priority = "priority";
    public const string Assignee = "assignee";
    public const string CustomerName = "customerName";
    public const string CustomerEmail = "customerEmail";
    public const string Sprint = "sprint";
    public const string StoryPoints = "storyPoints";
    public const string Type = "type";
    public const string Labels = "labels";
    public const string Attachment = "attachment";
}
