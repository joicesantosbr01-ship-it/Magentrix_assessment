using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Errors;
using SupportDashboard.Api.Services;

namespace SupportDashboard.Api.Controllers;

[ApiController]
[Route("api/tickets/{ticketId:int}/attachments")]
public sealed class TicketAttachmentsController(IAttachmentService attachments) : ControllerBase
{
    /// <summary>The files on a ticket, oldest first (without their content).</summary>
    [HttpGet]
    [Produces("application/json")]
    [ProducesResponseType<IReadOnlyList<AttachmentResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<IReadOnlyList<AttachmentResponse>> List(int ticketId, CancellationToken ct) =>
        attachments.ListAsync(ticketId, ct);

    /// <summary>
    /// Adds one file, sent as multipart form field "file". Up to 5 MB; images, PDF, text, CSV, JSON,
    /// Word, Excel and ZIP. 409 when the ticket already has 10 files.
    /// </summary>
    [HttpPost]
    [Consumes("multipart/form-data")]
    [Produces("application/json")]
    [RequestSizeLimit(AttachmentRules.MaxBytes + 1024 * 1024)]
    [UploadForm]
    [ProducesResponseType<AttachmentResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<AttachmentResponse>> Add(int ticketId, IFormFile? file, CancellationToken ct)
    {
        var attachment = await attachments.AddAsync(ticketId, file, ct);
        return CreatedAtAction(nameof(Download), new { ticketId, attachmentId = attachment.Id }, attachment);
    }

    /// <summary>The file itself, always as a download, with the content type the server chose for it.</summary>
    [HttpGet("{attachmentId:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Download(int ticketId, int attachmentId, CancellationToken ct)
    {
        var file = await attachments.DownloadAsync(ticketId, attachmentId, ct);
        // The browser must not guess a different type from the bytes.
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(file.Content, file.ContentType, file.FileName);
    }

    [HttpDelete("{attachmentId:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int ticketId, int attachmentId, CancellationToken ct)
    {
        await attachments.DeleteAsync(ticketId, attachmentId, ct);
        return NoContent();
    }
}
