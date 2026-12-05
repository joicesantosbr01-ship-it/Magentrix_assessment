using Microsoft.EntityFrameworkCore;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Errors;

namespace SupportDashboard.Api.Services;

public interface IProjectService
{
    Task<IReadOnlyList<ProjectResponse>> ListAsync(CancellationToken ct);
    Task<ProjectResponse> GetAsync(string key, CancellationToken ct);
    Task<ProjectResponse> CreateAsync(CreateProjectRequest request, CancellationToken ct);

    /// <summary>Every label used by the project's tickets, alphabetically; what the label pickers suggest.</summary>
    Task<IReadOnlyList<string>> LabelsAsync(string key, CancellationToken ct);

    /// <summary>Resolves a project named in a request body or query string; a missing or unknown key is a 400.</summary>
    Task<Project> RequireAsync(string? key, string field, CancellationToken ct);
}

public sealed class ProjectService(SupportDbContext db, TimeProvider time) : IProjectService
{
    public async Task<IReadOnlyList<ProjectResponse>> ListAsync(CancellationToken ct) =>
        // NOCASE so "acme" sorts with "Acme", as the client sorts a project it has just created.
        await ToResponse(db.Projects.AsNoTracking()
                .OrderBy(p => EF.Functions.Collate(p.Name, "NOCASE")).ThenBy(p => p.Key))
            .ToListAsync(ct);

    public async Task<ProjectResponse> GetAsync(string key, CancellationToken ct)
    {
        var normalized = NormalizeKey(key);
        return await ToResponse(db.Projects.AsNoTracking().Where(p => p.Key == normalized)).SingleOrDefaultAsync(ct)
            ?? throw new NotFoundException($"Project '{key}' was not found.");
    }

    public async Task<IReadOnlyList<string>> LabelsAsync(string key, CancellationToken ct)
    {
        var normalized = NormalizeKey(key);
        var project = await db.Projects.AsNoTracking().SingleOrDefaultAsync(p => p.Key == normalized, ct)
            ?? throw new NotFoundException($"Project '{key}' was not found.");

        // Labels are a JSON array per ticket, which SQLite cannot flatten through EF, so the (short) lists
        // of the labelled tickets are merged here.
        var perTicket = await db.Tickets.AsNoTracking()
            .Where(t => t.ProjectId == project.Id && t.Labels.Count > 0)
            .Select(t => t.Labels)
            .ToListAsync(ct);

        return perTicket.SelectMany(labels => labels).Distinct().Order(StringComparer.Ordinal).ToList();
    }

    public async Task<ProjectResponse> CreateAsync(CreateProjectRequest request, CancellationToken ct)
    {
        var name = request.Name?.Trim() ?? string.Empty;
        if (name.Length is < ProjectRules.NameMin or > ProjectRules.NameMax)
        {
            throw new RequestValidationException("name", ProjectRules.NameMessage);
        }

        // Checked before upper-casing: ToUpperInvariant turns some non-ASCII letters (e.g. the dotless "ı") into A–Z.
        var rawKey = request.Key?.Trim() ?? string.Empty;
        if (rawKey.Length is < ProjectRules.KeyMin or > ProjectRules.KeyMax || !rawKey.All(char.IsAsciiLetter))
        {
            throw new RequestValidationException("key", ProjectRules.KeyMessage);
        }

        var key = NormalizeKey(rawKey);

        if (await db.Projects.AnyAsync(p => p.Key == key, ct))
        {
            throw KeyInUse(key);
        }

        var project = new Project { Key = key, Name = name, CreatedAt = time.GetUtcNow().UtcDateTime };
        db.Projects.Add(project);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Another request created the same key after the check above; the unique index refused this one.
            throw KeyInUse(key);
        }

        return new ProjectResponse(project.Id, project.Key, project.Name, 0, null, project.CreatedAt);
    }

    public async Task<Project> RequireAsync(string? key, string field, CancellationToken ct)
    {
        var normalized = NormalizeKey(key);
        if (normalized.Length == 0)
        {
            throw new RequestValidationException(field, "A project is required.");
        }

        return await db.Projects.AsNoTracking().SingleOrDefaultAsync(p => p.Key == normalized, ct)
            ?? throw new RequestValidationException(field, $"Project '{key!.Trim()}' does not exist.");
    }

    private static ConflictException KeyInUse(string key) =>
        new($"The key {key} is already in use by another project.", "Key already in use");

    /// <summary>Keys are stored in capitals, so lookups from URLs work in any letter case.</summary>
    private static string NormalizeKey(string? key) => key?.Trim().ToUpperInvariant() ?? string.Empty;

    private static IQueryable<ProjectResponse> ToResponse(IQueryable<Project> projects) =>
        projects.Select(p => new ProjectResponse(
            p.Id,
            p.Key,
            p.Name,
            p.Tickets.Count(t => t.Status == TicketStatus.Open || t.Status == TicketStatus.InProgress),
            p.Sprints.Where(s => s.State == SprintState.Active).Select(s => s.Name).FirstOrDefault(),
            p.CreatedAt));
}
