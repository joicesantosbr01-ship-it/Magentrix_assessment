using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Services;

namespace SupportDashboard.Api.Controllers;

/// <summary>Actions on one sprint. Listing and creating live under the project (see ProjectsController).</summary>
[ApiController]
[Route("api/sprints/{id:int}")]
[Produces("application/json")]
public sealed class SprintsController(ISprintService sprints) : ControllerBase
{
    /// <summary>Changes the name, goal or dates of a planned or active sprint; a planned sprint's dates can also be cleared.</summary>
    [HttpPatch]
    [ProducesResponseType<SprintResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public Task<SprintResponse> Update(int id, UpdateSprintRequest request, CancellationToken ct) =>
        sprints.UpdateAsync(id, request, ct);

    /// <summary>Starts a planned sprint. 409 when it has no tickets or the project already has an active sprint.</summary>
    [HttpPost("start")]
    [ProducesResponseType<SprintResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public Task<SprintResponse> Start(int id, StartSprintRequest? request, CancellationToken ct) =>
        sprints.StartAsync(id, request ?? new StartSprintRequest(), ct);

    /// <summary>Completes the active sprint and moves its unfinished tickets to the backlog or a planned sprint.</summary>
    [HttpPost("complete")]
    [ProducesResponseType<CompleteSprintResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public Task<CompleteSprintResponse> Complete(int id, CompleteSprintRequest? request, CancellationToken ct) =>
        sprints.CompleteAsync(id, request ?? new CompleteSprintRequest(), ct);

    /// <summary>
    /// Remaining story points and tickets for each day of a started sprint, for the burndown chart.
    /// Days are counted in the time zone given as <c>tz</c> (an IANA id such as Europe/Berlin); without one, or
    /// with one the server does not know, in UTC. 409 when the sprint is still planned.
    /// </summary>
    [HttpGet("burndown")]
    [ProducesResponseType<SprintBurndownResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public Task<SprintBurndownResponse> Burndown(int id, [FromQuery] string? tz, CancellationToken ct) =>
        sprints.BurndownAsync(id, tz, ct);

    /// <summary>Deletes a planned sprint; its tickets return to the backlog.</summary>
    [HttpDelete]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await sprints.DeleteAsync(id, ct);
        return NoContent();
    }
}
