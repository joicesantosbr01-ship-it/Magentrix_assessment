using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Files on a ticket: upload rules, listing, download, delete and the activity they leave.</summary>
public class AttachmentTests : ApiTestBase
{
    private static MultipartFormDataContent Form(string fileName, byte[] content, string contentType = "application/octet-stream")
    {
        var part = new ByteArrayContent(content);
        part.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        return new MultipartFormDataContent { { part, "file", fileName } };
    }

    private Task<HttpResponseMessage> UploadAsync(int ticketId, string fileName, byte[]? content = null, string contentType = "application/octet-stream") =>
        Client.PostAsync($"/api/tickets/{ticketId}/attachments", Form(fileName, content ?? "hello"u8.ToArray(), contentType));

    private async Task<List<AttachmentResponse>> ListAsync(int ticketId) =>
        (await Client.GetFromJsonAsync<List<AttachmentResponse>>($"/api/tickets/{ticketId}/attachments", ApiFactory.Json))!;

    [Fact]
    public async Task File_is_stored_listed_counted_and_downloaded_unchanged()
    {
        var ticket = await Client.CreateAsync();
        var bytes = new byte[] { 1, 2, 3, 4, 5 };

        var response = await UploadAsync(ticket.Id, "error-log.txt", bytes);
        var created = await ReadAsync<AttachmentResponse>(response);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal("error-log.txt", created!.FileName);
        Assert.Equal(5, created.Size);
        Assert.False(created.IsImage);
        Assert.Equal("Alex Morgan", created.UploadedBy);

        Assert.Equal(created.Id, Assert.Single(await ListAsync(ticket.Id)).Id);
        Assert.Equal(1, (await Client.GetTicketAsync(ticket.Id)).AttachmentCount);

        var download = await Client.GetAsync($"/api/tickets/{ticket.Id}/attachments/{created.Id}");
        Assert.Equal(bytes, await download.Content.ReadAsByteArrayAsync());
        Assert.Equal("attachment", download.Content.Headers.ContentDisposition!.DispositionType);
        Assert.Equal("error-log.txt", download.Content.Headers.ContentDisposition.FileNameStar ?? download.Content.Headers.ContentDisposition.FileName);
        Assert.Equal("nosniff", download.Headers.GetValues("X-Content-Type-Options").Single());
    }

    [Fact]
    public async Task Content_type_comes_from_the_extension_not_from_the_upload()
    {
        var ticket = await Client.CreateAsync();

        var created = await ReadAsync<AttachmentResponse>(await UploadAsync(ticket.Id, "screen.PNG", contentType: "text/html"));
        var download = await Client.GetAsync($"/api/tickets/{ticket.Id}/attachments/{created!.Id}");

        Assert.Equal("image/png", created.ContentType);
        Assert.True(created.IsImage);
        Assert.Equal("image/png", download.Content.Headers.ContentType!.MediaType);
    }

    [Fact]
    public async Task Only_the_file_name_is_kept_from_a_path()
    {
        var ticket = await Client.CreateAsync();

        var created = await ReadAsync<AttachmentResponse>(await UploadAsync(ticket.Id, "../../secret/notes.txt"));

        Assert.Equal("notes.txt", created!.FileName);
    }

    [Theory]
    [InlineData("page.html")]
    [InlineData("drawing.svg")]
    [InlineData("run.exe")]
    [InlineData("no-extension")]
    public async Task File_type_that_is_not_accepted_returns_400(string fileName)
    {
        var ticket = await Client.CreateAsync();

        var response = await UploadAsync(ticket.Id, fileName);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Contains("file", problem!.Errors.Keys);
        Assert.Empty(await ListAsync(ticket.Id));
    }

    [Fact]
    public async Task Empty_and_oversized_files_return_400()
    {
        var ticket = await Client.CreateAsync();

        var empty = await UploadAsync(ticket.Id, "empty.txt", []);
        var large = await UploadAsync(ticket.Id, "large.txt", new byte[AttachmentRules.MaxBytes + 1]);

        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, large.StatusCode);
    }

    [Fact]
    public async Task Eleventh_file_returns_409()
    {
        var ticket = await Client.CreateAsync();
        for (var i = 0; i < AttachmentRules.MaxPerTicket; i++)
        {
            (await UploadAsync(ticket.Id, $"file-{i}.txt")).EnsureSuccessStatusCode();
        }

        var response = await UploadAsync(ticket.Id, "one-too-many.txt");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task Adding_and_removing_a_file_is_recorded_without_making_an_open_edit_stale()
    {
        var ticket = await Client.CreateAsync();

        var created = await ReadAsync<AttachmentResponse>(await UploadAsync(ticket.Id, "invoice.pdf"));
        var removed = await Client.DeleteAsync($"/api/tickets/{ticket.Id}/attachments/{created!.Id}");

        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        Assert.Empty(await ListAsync(ticket.Id));

        var after = await Client.GetTicketAsync(ticket.Id);
        Assert.Equal(ticket.Version, after.Version);
        Assert.Equal(0, after.AttachmentCount);

        var activity = await Client.GetStringAsync($"/api/tickets/{ticket.Id}/activity");
        Assert.Equal(2, activity.Split("\"attachment\"").Length - 1);
        // A change based on the version from before the upload still saves.
        Assert.Equal(HttpStatusCode.OK, (await Client.PatchTicketAsync(ticket.Id, new { priority = "High", version = ticket.Version })).StatusCode);
    }

    [Fact]
    public async Task Deleting_a_ticket_deletes_its_files()
    {
        var ticket = await Client.CreateAsync();
        (await UploadAsync(ticket.Id, "notes.txt")).EnsureSuccessStatusCode();

        (await Client.DeleteAsync($"/api/tickets/{ticket.Id}")).EnsureSuccessStatusCode();

        var remaining = 0;
        await Factory.WithDbAsync(db => { remaining = db.Attachments.Count(); return Task.CompletedTask; });
        Assert.Equal(0, remaining);
    }

    [Fact]
    public async Task Unknown_ticket_or_file_is_404_and_a_file_cannot_be_reached_through_another_ticket()
    {
        var ticket = await Client.CreateAsync();
        var other = await Client.CreateAsync();
        var created = await ReadAsync<AttachmentResponse>(await UploadAsync(ticket.Id, "notes.txt"));

        Assert.Equal(HttpStatusCode.NotFound, (await Client.GetAsync("/api/tickets/9999/attachments")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await UploadAsync(9999, "notes.txt")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Client.GetAsync($"/api/tickets/{ticket.Id}/attachments/9999")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Client.GetAsync($"/api/tickets/{other.Id}/attachments/{created!.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Client.DeleteAsync($"/api/tickets/{other.Id}/attachments/{created.Id}")).StatusCode);
    }

    [Fact]
    public async Task Upload_without_a_file_returns_400()
    {
        var ticket = await Client.CreateAsync();

        var response = await Client.PostAsync($"/api/tickets/{ticket.Id}/attachments", new MultipartFormDataContent { { new StringContent("x"), "other" } });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
