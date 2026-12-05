using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Data;

/// <summary>Fills an empty database with sample tickets so the dashboard has something to show on first run.</summary>
public static class SeedData
{
    public static void EnsureSeeded(SupportDbContext db, TimeProvider time)
    {
        if (db.Tickets.Any())
        {
            return;
        }

        var now = time.GetUtcNow().UtcDateTime;
        db.Tickets.Add(new Ticket
        {
            Title = "Refund not processed after cancellation",
            Description = "I cancelled my subscription last week but the refund has not arrived.",
            CustomerName = "Priya Nair",
            CustomerEmail = "priya@northwind.io",
            Priority = TicketPriority.High,
            CreatedAt = now.AddHours(-2),
            UpdatedAt = now.AddHours(-2),
            ResponseDueAt = now.AddHours(2),
        });
        db.SaveChanges();
    }
}
