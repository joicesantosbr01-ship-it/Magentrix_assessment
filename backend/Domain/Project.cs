namespace SupportDashboard.Api.Domain;

/// <summary>A stream of support work (e.g. Billing) with its own tickets, sprints and board.</summary>
public class Project
{
    public int Id { get; set; }

    /// <summary>Short unique code in capital letters, shown in ticket keys such as BILL-12. Never changes.</summary>
    public string Key { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }

    public List<Ticket> Tickets { get; set; } = [];
    public List<Sprint> Sprints { get; set; } = [];
}
