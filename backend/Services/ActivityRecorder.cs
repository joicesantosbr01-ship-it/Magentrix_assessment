using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Infrastructure;

namespace SupportDashboard.Api.Services;

/// <summary>
/// Adds activity events to a ticket that is being changed. Events are added to the tracked ticket,
/// so they are saved in the same SaveChanges as the change itself and history cannot disagree with the ticket.
/// </summary>
public sealed class ActivityRecorder(ICurrentUser currentUser)
{
    private const int MaxValueLength = 200;

    public void RecordCreated(Ticket ticket, DateTime at) =>
        ticket.Events.Add(NewEvent(TicketFields.Created, null, null, at));

    /// <summary>Records a change of <paramref name="field"/>; does nothing when the value did not change.</summary>
    public void RecordChange(Ticket ticket, string field, string? from, string? to, DateTime at)
    {
        if (string.Equals(from, to, StringComparison.Ordinal))
        {
            return;
        }

        // Descriptions can be long; the timeline only needs to say that it changed.
        if (field == TicketFields.Description)
        {
            from = null;
            to = null;
        }

        ticket.Events.Add(NewEvent(field, Truncate(from), Truncate(to), at));
    }

    /// <summary>
    /// A change event for a ticket that is not loaded, for changes saved without going through the ticket
    /// (and so without its version check), such as adding or removing a file.
    /// </summary>
    public TicketEvent ChangeEvent(int ticketId, string field, string? from, string? to, DateTime at)
    {
        var ev = NewEvent(field, Truncate(from), Truncate(to), at);
        ev.TicketId = ticketId;
        return ev;
    }

    /// <summary>
    /// Records a move between sprints (or the backlog) by name. Always recorded: two sprints may share a name,
    /// so the caller decides whether the sprint really changed.
    /// </summary>
    public void RecordSprintChange(Ticket ticket, string from, string to, DateTime at) =>
        ticket.Events.Add(NewEvent(TicketFields.Sprint, Truncate(from), Truncate(to), at));

    private TicketEvent NewEvent(string field, string? from, string? to, DateTime at) => new()
    {
        Field = field,
        FromValue = from,
        ToValue = to,
        Actor = currentUser.Name,
        CreatedAt = at,
    };

    private static string? Truncate(string? value) =>
        value is { Length: > MaxValueLength } ? value[..(MaxValueLength - 1)] + "…" : value;
}
