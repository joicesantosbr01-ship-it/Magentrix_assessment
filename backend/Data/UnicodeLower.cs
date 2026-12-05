using System.Data.Common;
using System.Runtime.CompilerServices;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace SupportDashboard.Api.Data;

/// <summary>
/// SQLite's own lower() only folds A-Z, so "ÉCOLE" would never match a search for "école". This registers
/// <see cref="Name"/>, the same Unicode-aware lower-casing .NET applies to the search term, on every connection
/// the context uses, and <see cref="SupportDbContext.UnicodeLower"/> maps it into queries.
/// </summary>
public sealed class UnicodeLowerInterceptor : DbCommandInterceptor
{
    public const string Name = "unicode_lower";

    public static readonly UnicodeLowerInterceptor Instance = new();

    // Registering on the command rather than when the connection opens also covers connections that were
    // opened before EF got them (the tests' in-memory database is one).
    private readonly ConditionalWeakTable<SqliteConnection, object> _registered = new();

    public override DbCommand CommandCreated(CommandEndEventData eventData, DbCommand result)
    {
        if (result.Connection is SqliteConnection connection && !_registered.TryGetValue(connection, out _))
        {
            // A closed connection keeps the function and adds it when it opens.
            connection.CreateFunction(Name, (string? value) => value?.ToLowerInvariant(), isDeterministic: true);
            _registered.AddOrUpdate(connection, new object());
        }

        return result;
    }
}
