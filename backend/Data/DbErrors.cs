using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace SupportDashboard.Api.Data;

public static class DbErrors
{
    private const int SqliteConstraint = 19;

    /// <summary>
    /// Whether the save failed because of one particular unique index, such as Projects.Key. Any other database
    /// failure is not a duplicate and must not be reported as one.
    /// </summary>
    public static bool IsUniqueViolation(this DbUpdateException error, string table, string column) =>
        error.InnerException is SqliteException { SqliteErrorCode: SqliteConstraint } sqlite &&
        sqlite.Message.Contains($"UNIQUE constraint failed: {table}.{column}", StringComparison.Ordinal);
}
