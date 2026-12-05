namespace SupportDashboard.Api.Domain;

/// <summary>Stored as integers; the "one active sprint per project" index filters on Active = 1.</summary>
public enum SprintState
{
    Planned = 0,
    Active = 1,
    Completed = 2,
}

/// <summary>A batch of a project's tickets planned for a fixed period. Tickets without a sprint are the backlog.</summary>
public class Sprint
{
    public int Id { get; set; }
    public int ProjectId { get; set; }
    public Project? Project { get; set; }

    public string Name { get; set; } = string.Empty;
    public string? Goal { get; set; }
    public DateOnly? StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public SprintState State { get; set; } = SprintState.Planned;

    public DateTime CreatedAt { get; set; }
    public DateTime? CompletedAt { get; set; }

    public List<Ticket> Tickets { get; set; } = [];
}
