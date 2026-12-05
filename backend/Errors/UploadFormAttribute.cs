using Microsoft.AspNetCore.Mvc.Filters;
using SupportDashboard.Api.Contracts;

namespace SupportDashboard.Api.Errors;

/// <summary>
/// Reads an upload's form before model binding. A body over the request size limit then gets the same
/// "larger than 5 MB" error on <c>file</c> as a file just over 5 MB, instead of the framework's form-read
/// message under an empty key. Runs after [RequestSizeLimit], which is an authorization filter.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class UploadFormAttribute : Attribute, IAsyncResourceFilter
{
    public async Task OnResourceExecutionAsync(ResourceExecutingContext context, ResourceExecutionDelegate next)
    {
        var request = context.HttpContext.Request;
        if (request.HasFormContentType)
        {
            try
            {
                await request.ReadFormAsync(context.HttpContext.RequestAborted);
            }
            catch (BadHttpRequestException e) when (e.StatusCode == StatusCodes.Status413PayloadTooLarge)
            {
                throw new RequestValidationException("file", AttachmentRules.TooLargeMessage);
            }
            catch (Exception e) when (e is InvalidDataException or IOException)
            {
                // Any other unreadable form: the failed read is cached, so model binding reports it as before.
            }
        }

        await next();
    }
}
