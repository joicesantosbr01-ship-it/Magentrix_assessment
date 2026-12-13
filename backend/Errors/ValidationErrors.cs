using System.Reflection;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace SupportDashboard.Api.Errors;

/// <summary>
/// The automatic 400 for invalid input, in the same shape as the errors the services raise:
/// application/problem+json with camelCase field keys and messages meant for people.
/// </summary>
public static partial class ValidationErrors
{
    public const string InvalidJsonMessage = "The request body is not valid JSON.";

    public static IActionResult Response(ActionContext context)
    {
        var body = context.ActionDescriptor.Parameters
            .FirstOrDefault(p => p.BindingInfo?.BindingSource == BindingSource.Body);
        var jsonFailed = context.ModelState.Keys.Any(k => k.StartsWith('$'));

        var errors = new ModelStateDictionary();
        foreach (var (key, entry) in context.ModelState)
        {
            if (entry.Errors.Count == 0)
            {
                continue;
            }

            var unknown = entry.Errors.Select(e => UnknownFieldPattern().Match(e.ErrorMessage)).FirstOrDefault(m => m.Success);
            if (unknown is not null)
            {
                // Valid JSON with a field the request does not have: name it, rather than call the body broken.
                errors.AddModelError(unknown.Groups[1].Value, "This field is not recognized.");
            }
            else if (key.StartsWith('$'))
            {
                // System.Text.Json's message names .NET types ("System.Nullable`1[...TicketPriority]"). A value of
                // the wrong type is reported on its field; broken JSON (a syntax error) on the body as a whole.
                var wrongType = entry.Errors.Any(e => e.ErrorMessage.Contains("could not be converted", StringComparison.Ordinal));
                var field = wrongType ? JsonField(key) : "body";
                errors.AddModelError(field, WrongValueMessage(field, body?.ParameterType));
            }
            else if (jsonFailed && key == body?.Name)
            {
                // "The request field is required." only says the body could not be read; the JSON error says why.
            }
            else
            {
                foreach (var message in entry.Errors.Select(e => e.ErrorMessage).Distinct())
                {
                    errors.AddModelError(key, string.IsNullOrEmpty(message) ? "The value is not valid." : message);
                }
            }
        }

        var problem = context.HttpContext.RequestServices.GetRequiredService<ProblemDetailsFactory>()
            .CreateValidationProblemDetails(context.HttpContext, errors);
        return new BadRequestObjectResult(problem) { ContentTypes = { "application/problem+json" } };
    }

    [GeneratedRegex("^The JSON property '([^']+)' could not be mapped")]
    private static partial Regex UnknownFieldPattern();

    /// <summary>"$.priority" and "$.labels[0]" name a field; anything else ("$") is the body as a whole.</summary>
    private static string JsonField(string path)
    {
        var match = JsonPropertyPattern().Match(path);
        if (!match.Success)
        {
            return "body";
        }

        var name = match.Groups[1].Value;
        return char.ToLowerInvariant(name[0]) + name[1..];
    }

    private static string WrongValueMessage(string field, Type? bodyType)
    {
        if (field == "body")
        {
            return InvalidJsonMessage;
        }

        var property = bodyType?.GetProperty(field, BindingFlags.Public | BindingFlags.Instance | BindingFlags.IgnoreCase);
        var type = property is null ? null : Nullable.GetUnderlyingType(property.PropertyType) ?? property.PropertyType;
        var label = Humanize(field);

        return type switch
        {
            { IsEnum: true } => $"{label} must be one of {string.Join(", ", Enum.GetNames(type))}.",
            _ when type == typeof(int) || type == typeof(long) => $"{label} must be a whole number.",
            _ when type == typeof(string) => $"{label} must be text.",
            _ when type is not null && typeof(IEnumerable<string>).IsAssignableFrom(type) => $"{label} must be a list of text.",
            _ => $"{label} has a value of the wrong type.",
        };
    }

    /// <summary>"customerEmail" → "Customer email".</summary>
    private static string Humanize(string field)
    {
        var words = WordStart().Replace(field, " $1").ToLowerInvariant();
        return char.ToUpperInvariant(words[0]) + words[1..];
    }

    [GeneratedRegex(@"^\$\.([A-Za-z_][A-Za-z0-9_]*)")]
    private static partial Regex JsonPropertyPattern();

    [GeneratedRegex("(?<!^)([A-Z])")]
    private static partial Regex WordStart();
}

/// <summary>
/// Serves every problem-details body as application/problem+json. The controllers' [Produces("application/json")]
/// describes their successful responses but would otherwise also apply to the automatic 400 and 415 bodies.
/// </summary>
public sealed class ProblemJsonContentTypeFilter : IAlwaysRunResultFilter, IOrderedFilter
{
    // Higher runs later, so this comes after [Produces] (order 0) and the client-error filter (-2000).
    public int Order => 1000;

    public void OnResultExecuting(ResultExecutingContext context)
    {
        if (context.Result is ObjectResult { Value: ProblemDetails } result)
        {
            result.ContentTypes.Clear();
            result.ContentTypes.Add("application/problem+json");
        }
    }

    public void OnResultExecuted(ResultExecutedContext context)
    {
    }
}
