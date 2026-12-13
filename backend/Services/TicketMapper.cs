using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Services;

public static class TicketMapper
{
    public static TicketResponse ToResponse(TicketRow row, DateTime now)
    {
        var ticket = row.Ticket;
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
            IsUnreviewed: ticket.Status == TicketStatus.Open && !row.HasActivity,
            ticket.Version,
            row.ProjectKey,
            Key: $"{row.ProjectKey}-{ticket.Id}",
            ticket.Type,
            ticket.Labels,
            row.AttachmentCount);
    }
}
