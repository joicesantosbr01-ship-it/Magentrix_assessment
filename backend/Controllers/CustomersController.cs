using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Services;

namespace SupportDashboard.Api.Controllers;

[ApiController]
[Route("api/customers")]
[Produces("application/json")]
public sealed class CustomersController(ICustomerService customers) : ControllerBase
{
    /// <summary>Every customer across all projects, one per email (any letter case), by name.</summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<CustomerOverview>>(StatusCodes.Status200OK)]
    public Task<IReadOnlyList<CustomerOverview>> List(CancellationToken ct) => customers.ListAsync(ct);

    /// <summary>One customer's latest ticket openings, status changes and comments, newest first.</summary>
    [HttpGet("timeline")]
    [ProducesResponseType<IReadOnlyList<CustomerTimelineItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<IReadOnlyList<CustomerTimelineItem>> Timeline([FromQuery] string? email, CancellationToken ct) =>
        customers.TimelineAsync(email, ct);
}
