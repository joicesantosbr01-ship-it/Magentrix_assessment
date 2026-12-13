namespace SupportDashboard.Api.Errors;

/// <summary>Thrown by services when a requested resource does not exist. Mapped to 404.</summary>
public sealed class NotFoundException(string message) : Exception(message);

/// <summary>
/// Thrown when a request cannot be applied to the resource as it is now: a stale version, a duplicate key,
/// or a state rule (e.g. one file too many on a ticket). Mapped to 409.
/// </summary>
public sealed class ConflictException(string message, string title = ConflictException.StaleTitle, string? code = null)
    : Exception(message)
{
    public const string StaleTitle = "This ticket was changed by someone else";

    /// <summary>Value of the <c>code</c> member of a stale-version problem, so clients need not read the wording.</summary>
    public const string StaleVersionCode = "stale_version";

    public string Title { get; } = title;

    /// <summary>A stable, machine-readable reason; null for conflicts that clients only show.</summary>
    public string? Code { get; } = code;

    public static ConflictException StaleVersion(string message) => new(message, StaleTitle, StaleVersionCode);
}

/// <summary>Thrown for a business rule a request breaks that model validation cannot express. Mapped to 400.</summary>
public sealed class RequestValidationException(string field, string message) : Exception(message)
{
    public string Field { get; } = field;
}
