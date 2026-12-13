using Microsoft.EntityFrameworkCore;
using SupportDashboard.Api.Data;

namespace SupportDashboard.Api.Services;

public interface ILabelService
{
    /// <summary>Every label used by any ticket, alphabetically; what the label pickers suggest.</summary>
    Task<IReadOnlyList<string>> ListAsync(CancellationToken ct);
}

public sealed class LabelService(SupportDbContext db) : ILabelService
{
    public async Task<IReadOnlyList<string>> ListAsync(CancellationToken ct)
    {
        // Labels are a JSON array per ticket, which SQLite cannot flatten through EF, so the (short) lists
        // of the labelled tickets are merged here.
        var perTicket = await db.Tickets.AsNoTracking()
            .Where(t => t.Labels.Count > 0)
            .Select(t => t.Labels)
            .ToListAsync(ct);

        return perTicket.SelectMany(labels => labels).Distinct().Order(StringComparer.Ordinal).ToList();
    }
}
