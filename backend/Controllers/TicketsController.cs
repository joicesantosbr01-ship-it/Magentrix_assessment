using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Services;

namespace SupportDashboard.Api.Controllers;

/// <summary>HTTP only: binding, status codes and routing. Rules live in <see cref="ITicketService"/>.</summary>
[ApiController]
[Route("api/tickets")]
[Produces("application/json")]
public sealed class TicketsController(ITicketService tickets) : ControllerBase
{
    /// <summary>Lists tickets with filtering, search, sorting and paging done in the database.</summary>
    [HttpGet]
    [ProducesResponseType<PagedResult<TicketResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public Task<PagedResult<TicketResponse>> List([FromQuery] TicketListQuery query, CancellationToken ct) =>
        tickets.ListAsync(query, ct);

    [HttpGet("{id:int}")]
    [ProducesResponseType<TicketResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<TicketResponse> Get(int id, CancellationToken ct) => tickets.GetAsync(id, ct);

    [HttpPost]
    [ProducesResponseType<TicketResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<TicketResponse>> Create(CreateTicketRequest request, CancellationToken ct)
    {
        var ticket = await tickets.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = ticket.Id }, ticket);
    }

    /// <summary>Changes only the fields sent. Send the version you last saw; a stale version returns 409.</summary>
    [HttpPatch("{id:int}")]
    [ProducesResponseType<TicketResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public Task<TicketResponse> Update(int id, UpdateTicketRequest request, CancellationToken ct) =>
        tickets.UpdateAsync(id, request, ct);

    /// <summary>Deletes the ticket with its comments and history.</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await tickets.DeleteAsync(id, ct);
        return NoContent();
    }
}
