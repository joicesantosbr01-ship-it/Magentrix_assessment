using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace SupportDashboard.Api.Errors;

/// <summary>
/// Turns domain exceptions into RFC 7807 problem details so controllers stay free of try/catch.
/// Anything unexpected falls through to the default handler, which returns a 500 without internals.
/// </summary>
public sealed class ProblemDetailsExceptionHandler(IProblemDetailsService problemDetails) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        ProblemDetails? problem = exception switch
        {
            NotFoundException e => new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Not found",
                Detail = e.Message,
            },
            ConflictException e => WithCode(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = e.Title,
                Detail = e.Message,
            }, e.Code),
            DbUpdateConcurrencyException => WithCode(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = ConflictException.StaleTitle,
                Detail = "Reload the ticket to see the latest version, then try again.",
            }, ConflictException.StaleVersionCode),
            RequestValidationException e => new ValidationProblemDetails(
                new Dictionary<string, string[]> { [e.Field] = [e.Message] })
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "One or more validation errors occurred.",
            },
            // E.g. a body over the server's size limit (413), which is the client's doing, not a server fault.
            BadHttpRequestException e => new ProblemDetails
            {
                Status = e.StatusCode,
                Title = e.StatusCode == StatusCodes.Status413PayloadTooLarge ? "Request too large" : "Bad request",
            },
            _ => null,
        };

        if (problem is null)
        {
            return false;
        }

        httpContext.Response.StatusCode = problem.Status!.Value;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problem,
            Exception = exception,
        });
    }

    private static ProblemDetails WithCode(ProblemDetails problem, string? code)
    {
        if (code is not null)
        {
            problem.Extensions["code"] = code;
        }

        return problem;
    }
}
