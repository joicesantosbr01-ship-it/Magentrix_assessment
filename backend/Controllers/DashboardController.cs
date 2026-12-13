using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Services;

namespace SupportDashboard.Api.Controllers;

[ApiController]
[Route("api")]
[Produces("application/json")]
public sealed class DashboardController(IDashboardService dashboard) : ControllerBase
{
    /// <summary>Counts by status, needs-attention counts and team workload for one project, or for all tickets when no project is given.</summary>
    [HttpGet("dashboard/summary")]
    [ProducesResponseType<DashboardSummary>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public Task<DashboardSummary> Summary([FromQuery] string? project, CancellationToken ct) =>
        dashboard.GetSummaryAsync(project, ct);

    /// <summary>People tickets can be assigned to.</summary>
    [HttpGet("team")]
    [ProducesResponseType<IReadOnlyList<string>>(StatusCodes.Status200OK)]
    public IReadOnlyList<string> Team() => Domain.Team.Members;
}
