namespace SupportDashboard.Api.Domain;

/// <summary>Stored as integers in workflow order so the database can sort by status meaningfully.</summary>
public enum TicketStatus
{
    Open = 0,
    InProgress = 1,
    Resolved = 2,
    Closed = 3,
}

/// <summary>Stored as integers in severity order so "sort by priority" puts High first when descending.</summary>
public enum TicketPriority
{
    Low = 0,
    Medium = 1,
    High = 2,
}

/// <summary>What kind of request this is. Stored as an integer; new tickets are questions unless told otherwise.</summary>
public enum TicketType
{
    Question = 0,
    Bug = 1,
    Request = 2,
    Incident = 3,
}

public class Ticket
{
    public int Id { get; set; }

    /// <summary>Set when the ticket is created and never changed.</summary>
    public int ProjectId { get; set; }
    public Project? Project { get; set; }

    /// <summary>Null means the ticket is in its project's backlog.</summary>
    public int? SprintId { get; set; }
    public Sprint? Sprint { get; set; }

    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public TicketStatus Status { get; set; } = TicketStatus.Open;
    public TicketPriority Priority { get; set; } = TicketPriority.Medium;
    public TicketType Type { get; set; } = TicketType.Question;

    /// <summary>Free tags such as "payments" or "mobile": lower case, sorted, at most five. Stored as a JSON array.</summary>
    public List<string> Labels { get; set; } = [];
    public string CustomerName { get; set; } = string.Empty;
    public string CustomerEmail { get; set; } = string.Empty;
    public string? Assignee { get; set; }

    /// <summary>The estimate, 1 to 100; null until someone estimates the ticket.</summary>
    public int? StoryPoints { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    /// <summary>CreatedAt + the first-response target for the current priority. Stored so overdue tickets can be filtered in SQL.</summary>
    public DateTime ResponseDueAt { get; set; }

    /// <summary>Time of the first comment or first status change away from Open; null until someone responds.</summary>
    public DateTime? FirstResponseAt { get; set; }

    /// <summary>Optimistic concurrency token: incremented on every update, compared against the client's copy.</summary>
    public int Version { get; set; } = 1;

    public List<Comment> Comments { get; set; } = [];
    public List<TicketEvent> Events { get; set; } = [];
    public List<Attachment> Attachments { get; set; } = [];
}
