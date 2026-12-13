using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Services;

namespace SupportDashboard.Api.Controllers;

[ApiController]
[Route("api/labels")]
[Produces("application/json")]
public sealed class LabelsController(ILabelService labels) : ControllerBase
{
    /// <summary>The labels used by any ticket, alphabetically.</summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<string>>(StatusCodes.Status200OK)]
    public Task<IReadOnlyList<string>> List(CancellationToken ct) => labels.ListAsync(ct);
}
