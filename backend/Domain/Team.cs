namespace SupportDashboard.Api.Domain;

/// <summary>
/// The support team tickets can be assigned to. A fixed list stands in for a users table,
/// which is out of scope without authentication.
/// </summary>
public static class Team
{
    public static readonly IReadOnlyList<string> Members = ["Alex Morgan", "Dana Lee", "Sam Patel"];

    public static bool IsMember(string name) => Members.Contains(name, StringComparer.Ordinal);
}
