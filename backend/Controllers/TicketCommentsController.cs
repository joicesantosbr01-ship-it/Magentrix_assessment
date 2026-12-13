using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Services;

namespace SupportDashboard.Api.Controllers;

[ApiController]
[Route("api/tickets/{ticketId:int}")]
[Produces("application/json")]
public sealed class TicketCommentsController(ICommentService comments) : ControllerBase
{
    /// <summary>A ticket's comments, oldest first.</summary>
    [HttpGet("comments")]
    [ProducesResponseType<IReadOnlyList<CommentResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<IReadOnlyList<CommentResponse>> List(int ticketId, CancellationToken ct) =>
        comments.ListAsync(ticketId, ct);

    /// <summary>One comment of a ticket.</summary>
    [HttpGet("comments/{id:int}")]
    [ProducesResponseType<CommentResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<CommentResponse> Get(int ticketId, int id, CancellationToken ct) => comments.GetAsync(ticketId, id, ct);

    /// <summary>Adds a comment as the current user.</summary>
    [HttpPost("comments")]
    [ProducesResponseType<CommentResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CommentResponse>> Add(int ticketId, AddCommentRequest request, CancellationToken ct)
    {
        var comment = await comments.AddAsync(ticketId, request, ct);
        return CreatedAtAction(nameof(Get), new { ticketId, id = comment.Id }, comment);
    }

    /// <summary>Comments and field changes merged into one timeline, oldest first.</summary>
    [HttpGet("activity")]
    [ProducesResponseType<IReadOnlyList<ActivityItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<IReadOnlyList<ActivityItem>> Activity(int ticketId, CancellationToken ct) =>
        comments.ActivityAsync(ticketId, ct);
}
