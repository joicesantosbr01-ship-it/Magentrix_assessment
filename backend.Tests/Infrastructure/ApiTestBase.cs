using System.Net.Http.Json;
using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Tests.Infrastructure;

/// <summary>
/// xUnit creates a new instance per test, so every test gets a fresh app, database and clock.
/// One project exists from the start (<see cref="ProjectKey"/>, id 1), because every ticket needs one.
/// </summary>
public abstract class ApiTestBase : IDisposable
{
    public const string ProjectKey = "SUP";
    public const int ProjectId = 1;

    protected ApiFactory Factory { get; } = new();
    protected HttpClient Client { get; }

    protected ApiTestBase()
    {
        Client = Factory.CreateClient();
        Factory.WithDbAsync(async db =>
        {
            db.Projects.Add(new Project { Key = ProjectKey, Name = "Support", CreatedAt = ApiFactory.Start.UtcDateTime });
            await db.SaveChangesAsync();
        }).GetAwaiter().GetResult();
    }

    protected Task<T?> ReadAsync<T>(HttpResponseMessage response) =>
        response.Content.ReadFromJsonAsync<T>(ApiFactory.Json);

    public void Dispose()
    {
        Client.Dispose();
        Factory.Dispose();
        GC.SuppressFinalize(this);
    }
}
