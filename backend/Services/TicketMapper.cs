using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Services;

public static class TicketMapper
{
    public static TicketResponse ToResponse(Ticket ticket, bool hasActivity, DateTime now)
    {
        var response = ResponseTargets.Evaluate(ticket, now);
        return new TicketResponse(
            ticket.Id,
            ticket.Title,
            ticket.Description,
            ticket.Status,
            ticket.Priority,
            ticket.CustomerName,
            ticket.CustomerEmail,
            ticket.Assignee,
            ticket.CreatedAt,
            ticket.UpdatedAt,
            ticket.ResponseDueAt,
            ticket.FirstResponseAt,
            response.State,
            response.Label,
            IsUnreviewed: ticket.Status == TicketStatus.Open && !hasActivity,
            ticket.Version);
    }
}
