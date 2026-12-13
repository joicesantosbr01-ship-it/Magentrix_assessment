using System.Net;
using System.Net.Http.Headers;
using System.Text;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Requests from other sites, searching by ticket key, and input the API used to accept silently.</summary>
public class HardeningTests : ApiTestBase
{
    private async Task<HttpResponseMessage> UploadFrom(string? origin, int ticketId)
    {
        var file = new ByteArrayContent("x"u8.ToArray());
        file.Headers.ContentType = new MediaTypeHeaderValue("text/plain");
        var request = new HttpRequestMessage(HttpMethod.Post, $"/api/tickets/{ticketId}/attachments")
        {
            Content = new MultipartFormDataContent { { file, "file", "a.txt" } },
        };
        if (origin is not null)
        {
            request.Headers.Add("Origin", origin);
        }

        return await Client.SendAsync(request);
    }

    [Theory]
    [InlineData("http://evil.example")]
    [InlineData("https://localhost.evil.example")]
    [InlineData("null")]
    public async Task A_page_on_another_site_cannot_write(string origin)
    {
        var ticket = await Client.CreateAsync();

        var response = await UploadFrom(origin, ticket.Id);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(0, (await Client.GetTicketAsync(ticket.Id)).AttachmentCount);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("http://localhost:5173")]
    [InlineData("http://127.0.0.1:5190")]
    public async Task The_app_and_tools_on_this_computer_can_write(string? origin)
    {
        var ticket = await Client.CreateAsync();

        var response = await UploadFrom(origin, ticket.Id);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task A_request_for_an_unknown_host_name_is_refused()
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/projects");
        request.Headers.Host = "attacker.example";

        var response = await Client.SendAsync(request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Search_finds_a_ticket_by_its_key_in_any_letter_case()
    {
        var wanted = await Client.CreateAsync(TicketApi.NewTicket(title: "The one"));
        await Client.CreateAsync(TicketApi.NewTicket(title: "Another"));

        var found = await Client.ListAsync($"?search={wanted.Key.ToLowerInvariant()}");
        var otherProject = await Client.ListAsync($"?search=ZZ-{wanted.Id}");

        Assert.Equal([wanted.Id], found.Items.Select(t => t.Id));
        Assert.Empty(otherProject.Items);
    }

    [Theory]
    [InlineData("""{"version":1,"stauts":"Closed"}""")]
    [InlineData("""{"version":1,"projectKey":"SUP"}""")]
    public async Task An_update_with_a_field_the_api_does_not_have_is_refused(string body)
    {
        var ticket = await Client.CreateAsync();

        var response = await Client.PatchAsync($"/api/tickets/{ticket.Id}", new StringContent(body, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("a@b.co?bcc=x%40evil.com")]
    [InlineData("a@b.co&cc=x.com")]
    [InlineData("a@b.co/path")]
    public async Task An_email_that_would_change_a_mail_link_is_refused(string email)
    {
        var response = await Client.PostAsync("/api/tickets", System.Net.Http.Json.JsonContent.Create(
            TicketApi.NewTicket(customerEmail: email), options: ApiFactory.Json));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_field_the_api_does_not_have_is_named_in_the_error()
    {
        var response = await Client.PostAsync(
            "/api/projects", new StringContent(""""{"name":"Extra","key":"XX","color":"red"}"""", Encoding.UTF8, "application/json"));

        var body = await response.Content.ReadAsStringAsync();
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("\"color\"", body);
        Assert.DoesNotContain("not valid JSON", body);
    }

    [Fact]
    public async Task A_name_under_localhost_counts_as_this_computer()
    {
        var ticket = await Client.CreateAsync();

        var response = await UploadFrom("http://app.localhost:5173", ticket.Id);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }
}
