namespace SupportDashboard.Api.Errors;

/// <summary>Thrown by services when a requested resource does not exist. Mapped to 404.</summary>
public sealed class NotFoundException(string message) : Exception(message);

/// <summary>Thrown when an update was based on a stale version of the resource. Mapped to 409.</summary>
public sealed class ConflictException(string message) : Exception(message);

/// <summary>Thrown for a business rule a request breaks that model validation cannot express. Mapped to 400.</summary>
public sealed class RequestValidationException(string field, string message) : Exception(message)
{
    public string Field { get; } = field;
}
