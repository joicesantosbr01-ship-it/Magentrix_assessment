namespace SupportDashboard.Api.Errors;

/// <summary>Thrown by services when a requested resource does not exist. Mapped to 404.</summary>
public sealed class NotFoundException(string message) : Exception(message);

/// <summary>
/// Thrown when a request cannot be applied to the resource as it is now: a stale version, a duplicate key,
/// or a state rule (e.g. starting a second sprint). Mapped to 409.
/// </summary>
public sealed class ConflictException(string message, string title = ConflictException.StaleTitle) : Exception(message)
{
    public const string StaleTitle = "This ticket was changed by someone else";

    public string Title { get; } = title;
}

/// <summary>Thrown for a business rule a request breaks that model validation cannot express. Mapped to 400.</summary>
public sealed class RequestValidationException(string field, string message) : Exception(message)
{
    public string Field { get; } = field;
}
