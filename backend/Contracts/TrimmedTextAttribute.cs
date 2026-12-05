using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;

namespace SupportDashboard.Api.Contracts;

/// <summary>
/// Checks a text field the way the services store it: after trimming. [StringLength] and [RegularExpression]
/// look at the raw value, so they reject " bob@example.com " and accept "" (which would clear a required field
/// on a partial update). Null means "not sent" and is only an error when <see cref="Required"/> is set.
/// </summary>
[AttributeUsage(AttributeTargets.Property | AttributeTargets.Field | AttributeTargets.Parameter)]
public sealed class TrimmedTextAttribute(int minimumLength, int maximumLength) : ValidationAttribute
{
    public bool Required { get; init; }

    /// <summary>Optional pattern the trimmed value must match.</summary>
    public string? Pattern { get; init; }

    public override bool RequiresValidationContext => false;

    public override bool IsValid(object? value)
    {
        if (value is null)
        {
            return !Required;
        }

        if (value is not string text)
        {
            return false;
        }

        var trimmed = text.Trim();
        return trimmed.Length >= Math.Max(minimumLength, 1)
            && trimmed.Length <= maximumLength
            && (Pattern is null || Regex.IsMatch(trimmed, Pattern, RegexOptions.None, TimeSpan.FromSeconds(1)));
    }
}
