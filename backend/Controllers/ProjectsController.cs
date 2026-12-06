using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Services;

namespace SupportDashboard.Api.Controllers;

[ApiController]
[Route("api/projects")]
[Produces("application/json")]
public sealed class ProjectsController(IProjectService projects, ISprintService sprints) : ControllerBase
{
    /// <summary>All projects by name, each with its active ticket count and running sprint.</summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<ProjectResponse>>(StatusCodes.Status200OK)]
    public Task<IReadOnlyList<ProjectResponse>> List(CancellationToken ct) => projects.ListAsync(ct);

    /// <summary>One project by key; the key matches in any letter case.</summary>
    [HttpGet("{key}")]
    [ProducesResponseType<ProjectResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<ProjectResponse> Get(string key, CancellationToken ct) => projects.GetAsync(key, ct);

    [HttpPost]
    [ProducesResponseType<ProjectResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ProjectResponse>> Create(CreateProjectRequest request, CancellationToken ct)
    {
        var project = await projects.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { key = project.Key }, project);
    }

    /// <summary>The labels used by the project's tickets, alphabetically.</summary>
    [HttpGet("{key}/labels")]
    [ProducesResponseType<IReadOnlyList<string>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<IReadOnlyList<string>> Labels(string key, CancellationToken ct) => projects.LabelsAsync(key, ct);

    /// <summary>The customers of the project's tickets, one per email (any letter case), by name.</summary>
    [HttpGet("{key}/customers")]
    [ProducesResponseType<IReadOnlyList<CustomerSummary>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<IReadOnlyList<CustomerSummary>> Customers(string key, CancellationToken ct) => projects.CustomersAsync(key, ct);

    /// <summary>A project's sprints: active first, then planned, then completed (latest first).</summary>
    [HttpGet("{key}/sprints")]
    [ProducesResponseType<IReadOnlyList<SprintResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<IReadOnlyList<SprintResponse>> Sprints(string key, CancellationToken ct) => sprints.ListAsync(key, ct);

    /// <summary>Creates a planned sprint. With no name it is called "Sprint N".</summary>
    [HttpPost("{key}/sprints")]
    [ProducesResponseType<SprintResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SprintResponse>> CreateSprint(string key, CreateSprintRequest? request, CancellationToken ct)
    {
        var sprint = await sprints.CreateAsync(key, request ?? new CreateSprintRequest(), ct);
        return CreatedAtAction(nameof(Sprints), new { key = sprint.ProjectKey }, sprint);
    }
}
