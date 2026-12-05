using System.Net.Http.Json;
using SupportDashboard.Api.Contracts;

namespace SupportDashboard.Api.Tests.Infrastructure;

/// <summary>Small helpers so tests read as scenarios rather than HTTP plumbing.</summary>
public static class TicketApi
{
    public static object NewTicket(
        string title = "Cannot export invoices",
        string description = "The export button spins forever.",
        string customerName = "Aisha Bello",
        string customerEmail = "aisha@kindred.app",
        string priority = "Medium",
        string? assignee = null,
        string? projectKey = ApiTestBase.ProjectKey,
        int? sprintId = null) =>
        new { title, description, customerName, customerEmail, priority, assignee, projectKey, sprintId };

    public static async Task<TicketResponse> CreateAsync(this HttpClient client, object? ticket = null)
    {
        var response = await client.PostAsJsonAsync("/api/tickets", ticket ?? NewTicket(), ApiFactory.Json);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<TicketResponse>(ApiFactory.Json))!;
    }

    public static Task<HttpResponseMessage> PatchTicketAsync(this HttpClient client, int id, object body) =>
        client.PatchAsJsonAsync($"/api/tickets/{id}", body, ApiFactory.Json);

    public static async Task<TicketResponse> GetTicketAsync(this HttpClient client, int id) =>
        (await client.GetFromJsonAsync<TicketResponse>($"/api/tickets/{id}", ApiFactory.Json))!;

    public static async Task<PagedResult<TicketResponse>> ListAsync(this HttpClient client, string query = "") =>
        (await client.GetFromJsonAsync<PagedResult<TicketResponse>>($"/api/tickets{query}", ApiFactory.Json))!;

    public static async Task<SprintResponse> CreateSprintAsync(
        this HttpClient client, object? sprint = null, string projectKey = ApiTestBase.ProjectKey)
    {
        var response = await client.PostAsJsonAsync($"/api/projects/{projectKey}/sprints", sprint ?? new { }, ApiFactory.Json);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<SprintResponse>(ApiFactory.Json))!;
    }
}
