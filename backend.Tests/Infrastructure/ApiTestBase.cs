using System.Net.Http.Json;

namespace SupportDashboard.Api.Tests.Infrastructure;

/// <summary>xUnit creates a new instance per test, so every test gets a fresh app, database and clock.</summary>
public abstract class ApiTestBase : IDisposable
{
    protected ApiFactory Factory { get; } = new();
    protected HttpClient Client { get; }

    protected ApiTestBase()
    {
        Client = Factory.CreateClient();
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
