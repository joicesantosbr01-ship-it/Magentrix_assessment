namespace SupportDashboard.Api.Infrastructure;

/// <summary>
/// Refuses changes asked for by a page on another site. There is no sign-in, so without this any website open in the
/// manager's browser could write to the API (a file upload needs no CORS preflight). Browsers send Origin with every
/// such request; tools such as curl send none and are let through.
/// </summary>
public static class LocalOriginGuard
{
    public static IApplicationBuilder UseLocalOriginGuard(this IApplicationBuilder app) => app.Use(async (context, next) =>
    {
        if (IsAllowed(context.Request))
        {
            await next(context);
            return;
        }

        await Results.Problem(
                statusCode: StatusCodes.Status403Forbidden,
                title: "Request from another site",
                detail: "Changes are accepted only from this application.")
            .ExecuteAsync(context);
    });

    /// <summary>Reading is harmless here; a change must come from this computer or from the API's own address.</summary>
    private static bool IsAllowed(HttpRequest request)
    {
        if (HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method) || HttpMethods.IsOptions(request.Method))
        {
            return true;
        }

        var origin = request.Headers.Origin.ToString();
        return origin.Length == 0 ||
            (Uri.TryCreate(origin, UriKind.Absolute, out var uri) &&
             (uri.IsLoopback ||
             uri.Host.EndsWith(".localhost", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(uri.Authority, request.Host.Value, StringComparison.OrdinalIgnoreCase)));
    }
}
