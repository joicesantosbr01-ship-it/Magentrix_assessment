using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Domain;
using SupportDashboard.Api.Errors;
using SupportDashboard.Api.Tests.Infrastructure;

namespace SupportDashboard.Api.Tests;

/// <summary>Regressions from QA of the API surface: input validation, error shape and races.</summary>
public class BackendApiRegressionTests : ApiTestBase
{
    private const string ProblemJson = "application/problem+json";

    /// <summary>
    /// A clock that runs a hook the next time a service reads the time. Services read it between loading
    /// data and saving, so the hook can play a second request landing in that gap.
    /// </summary>
    private sealed class HookedClock(TimeProvider inner) : TimeProvider
    {
        public Action? Next { get; set; }

        public override DateTimeOffset GetUtcNow()
        {
            var hook = Next;
            Next = null;
            hook?.Invoke();
            return inner.GetUtcNow();
        }
    }

    private (HttpClient Client, HookedClock Clock, WebApplicationFactory<Program> Host) HookedApp()
    {
        var clock = new HookedClock(Factory.Clock);
        var host = Factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(clock);
        }));
        return (host.CreateClient(), clock, host);
    }

    private void InAnotherRequest(Func<SupportDbContext, Task> change) =>
        Factory.WithDbAsync(change).GetAwaiter().GetResult();

    private static MultipartFormDataContent Upload(string fileName, int bytes = 5)
    {
        var part = new ByteArrayContent(new byte[bytes]);
        part.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        return new MultipartFormDataContent { { part, "file", fileName } };
    }

    [Theory]
    [InlineData("status=Resolved,InProgress")]
    [InlineData("type=Bug,Request")]
    [InlineData("view=Overdue,High")]
    [InlineData("status=1")]
    [InlineData("sortBy=1")]
    public async Task Comma_lists_and_numbers_for_enum_filters_are_rejected_naming_the_value(string query)
    {
        var response = await Client.GetAsync($"/api/tickets?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(query.Split('=')[1], await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Enum_filters_still_accept_names_in_any_case()
    {
        await Client.CreateAsync();

        var page = await Client.ListAsync("?status=open&status=InProgress&sortBy=created&sortDir=desc&view=unreviewed");

        Assert.Equal(1, page.TotalCount);
    }

    [Fact]
    public async Task Label_filter_is_normalized_like_stored_labels()
    {
        var response = await Client.PostAsJsonAsync("/api/tickets", new
        {
            title = "Labelled ticket",
            description = "Has a two-word label.",
            customerName = "Aisha Bello",
            customerEmail = "aisha@kindred.app",
            priority = "Medium",
            projectKey = ProjectKey,
            labels = new[] { "Mobile App" },
        }, ApiFactory.Json);
        response.EnsureSuccessStatusCode();

        Assert.Equal(1, (await Client.ListAsync("?label=Mobile%20App")).TotalCount);
        Assert.Equal(1, (await Client.ListAsync("?label=mobile-app")).TotalCount);
    }

    [Fact]
    public async Task Page_too_large_says_what_the_range_is()
    {
        var response = await Client.GetAsync("/api/tickets?page=100001");

        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Equal(["Page must be between 1 and 100000."], problem!.Errors["page"]);
    }

    [Fact]
    public async Task Patch_cannot_clear_the_customer_email()
    {
        var ticket = await Client.CreateAsync();

        var response = await Client.PatchTicketAsync(ticket.Id, new { customerEmail = "", version = ticket.Version });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Equal([TicketRules.EmailMessage], problem!.Errors["customerEmail"]);
        Assert.Equal("aisha@kindred.app", (await Client.GetTicketAsync(ticket.Id)).CustomerEmail);
    }

    [Fact]
    public async Task Text_fields_are_validated_after_trimming()
    {
        var ticket = await Client.CreateAsync(TicketApi.NewTicket(title: "   " + new string('x', 119) + "   "));
        var patched = await Client.PatchTicketAsync(ticket.Id, new { customerEmail = " bob@example.com ", version = ticket.Version });
        var comment = await Client.PostAsJsonAsync($"/api/tickets/{ticket.Id}/comments",
            new { text = "  " + new string('c', AddCommentRequest.TextMax) + "  " }, ApiFactory.Json);

        Assert.Equal(119, ticket.Title.Length);
        Assert.Equal(HttpStatusCode.OK, patched.StatusCode);
        Assert.Equal("bob@example.com", (await ReadAsync<TicketResponse>(patched))!.CustomerEmail);
        Assert.Equal(HttpStatusCode.Created, comment.StatusCode);
    }

    [Fact]
    public async Task Each_invalid_field_gets_one_message_under_its_camel_case_name()
    {
        var response = await Client.PostAsJsonAsync("/api/tickets",
            TicketApi.NewTicket(title: "", customerEmail: "   ", customerName: ""), ApiFactory.Json);

        Assert.Equal(ProblemJson, response.Content.Headers.ContentType?.MediaType);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Equal(["customerEmail", "customerName", "title"], problem!.Errors.Keys.Order(StringComparer.Ordinal));
        Assert.Equal([TicketRules.TitleMessage], problem.Errors["title"]);
        Assert.Equal([TicketRules.EmailMessage], problem.Errors["customerEmail"]);
    }

    [Theory]
    [InlineData("""{"title":"New title","priority":"Urgent","version":1}""", "priority", "Priority must be one of Low, Medium, High.")]
    [InlineData("""{"storyPoints":2.5,"version":1}""", "storyPoints", "Story points must be a whole number.")]
    [InlineData("""{"version":1""", "body", ValidationErrors.InvalidJsonMessage)]
    [InlineData("not json", "body", ValidationErrors.InvalidJsonMessage)]
    public async Task Wrong_json_types_get_a_plain_message_without_type_names(string json, string field, string message)
    {
        var ticket = await Client.CreateAsync();

        var response = await Client.PatchAsync($"/api/tickets/{ticket.Id}",
            new StringContent(json, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(ProblemJson, response.Content.Headers.ContentType?.MediaType);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("System.", body);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Equal([field], problem!.Errors.Keys);
        Assert.Equal([message], problem.Errors[field]);
    }

    [Fact]
    public async Task Automatic_400_and_415_responses_are_problem_json()
    {
        var invalidQuery = await Client.GetAsync("/api/tickets?page=0");
        var noContentType = await Client.PostAsync("/api/projects", new StringContent("{}", null, "text/plain"));
        var invalidComment = await Client.PostAsJsonAsync("/api/tickets/1/comments", new { text = "" }, ApiFactory.Json);

        Assert.Equal(HttpStatusCode.BadRequest, invalidQuery.StatusCode);
        Assert.Equal(ProblemJson, invalidQuery.Content.Headers.ContentType?.MediaType);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, noContentType.StatusCode);
        Assert.Equal(ProblemJson, noContentType.Content.Headers.ContentType?.MediaType);
        Assert.Equal(HttpStatusCode.BadRequest, invalidComment.StatusCode);
        Assert.Equal(ProblemJson, invalidComment.Content.Headers.ContentType?.MediaType);
    }

    [Theory]
    [InlineData(-7)]
    [InlineData(0)]
    public async Task Create_rejects_a_sprint_id_below_1_like_patch_does(int sprintId)
    {
        var response = await Client.PostAsJsonAsync("/api/tickets", TicketApi.NewTicket(sprintId: sprintId), ApiFactory.Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Contains("sprintId", problem!.Errors.Keys);
    }

    [Fact]
    public async Task Request_body_over_the_size_limit_is_413_not_500()
    {
        var handler = new ProblemDetailsExceptionHandler(Factory.Services.GetRequiredService<IProblemDetailsService>());
        var context = new DefaultHttpContext { RequestServices = Factory.Services };
        context.Response.Body = new MemoryStream();

        var handled = await handler.TryHandleAsync(
            context, new BadHttpRequestException("Request body too large.", StatusCodes.Status413PayloadTooLarge), default);

        Assert.True(handled);
        Assert.Equal(StatusCodes.Status413PayloadTooLarge, context.Response.StatusCode);
    }

    /// <summary>A form that fails to read the way Kestrel does when the body passes [RequestSizeLimit].</summary>
    private sealed class OversizedFormFeature : IFormFeature
    {
        public bool HasFormContentType => true;
        public IFormCollection? Form { get; set; }
        public IFormCollection ReadForm() => throw TooLarge();
        public Task<IFormCollection> ReadFormAsync(CancellationToken cancellationToken) => throw TooLarge();
        private static BadHttpRequestException TooLarge() =>
            new("Request body too large.", StatusCodes.Status413PayloadTooLarge);
    }

    [Fact]
    public async Task Upload_over_the_request_limit_gets_the_file_size_message()
    {
        // TestServer does not enforce [RequestSizeLimit], so the 413 is played through the filter directly.
        var http = new DefaultHttpContext();
        http.Features.Set<IFormFeature>(new OversizedFormFeature());
        var context = new ResourceExecutingContext(
            new ActionContext(http, new RouteData(), new ActionDescriptor()), [], []);
        var reachedAction = false;

        var error = await Assert.ThrowsAsync<RequestValidationException>(() => new UploadFormAttribute().OnResourceExecutionAsync(
            context, () => { reachedAction = true; return Task.FromResult<ResourceExecutedContext>(null!); }));

        Assert.Equal("file", error.Field);
        Assert.Equal(AttachmentRules.TooLargeMessage, error.Message);
        Assert.False(reachedAction);
    }

    [Fact]
    public async Task Upload_over_5_MB_gets_the_file_size_message_from_the_service()
    {
        // Under the request limit's 1 MB of headroom, or wherever the limit is not enforced (as in TestServer).
        var ticket = await Client.CreateAsync();

        var response = await Client.PostAsync($"/api/tickets/{ticket.Id}/attachments", Upload("big.txt", 7 * 1024 * 1024));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Equal([AttachmentRules.TooLargeMessage], problem!.Errors["file"]);
    }

    [Fact]
    public async Task File_name_with_a_right_to_left_override_is_rejected()
    {
        var ticket = await Client.CreateAsync();

        var response = await Client.PostAsync($"/api/tickets/{ticket.Id}/attachments", Upload("report‮fdp.png"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("report⁧fdp.png")] // right-to-left isolate
    [InlineData("report‏fdp.png")] // right-to-left mark
    public async Task File_name_with_other_bidi_controls_is_rejected(string fileName)
    {
        var ticket = await Client.CreateAsync();

        var response = await Client.PostAsync($"/api/tickets/{ticket.Id}/attachments", Upload(fileName));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Equal([AttachmentRules.NameMessage], problem!.Errors["file"]);
    }

    [Theory]
    [InlineData("می‌خواهم.txt")] // Persian with a zero-width non-joiner
    [InlineData("team-\U0001F469‍\U0001F4BB.txt")] // emoji sequence with a zero-width joiner
    public async Task File_name_with_a_joiner_or_non_joiner_is_accepted(string fileName)
    {
        var ticket = await Client.CreateAsync();

        var response = await Client.PostAsync($"/api/tickets/{ticket.Id}/attachments", Upload(fileName));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var attachment = await ReadAsync<AttachmentResponse>(response);
        Assert.Equal(fileName, attachment!.FileName);
    }

    [Fact]
    public async Task Project_key_must_be_ascii_letters_before_it_is_capitalized()
    {
        var response = await Client.PostAsJsonAsync("/api/projects", new { name = "Turkish", key = "ıd" }, ApiFactory.Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ReadAsync<ValidationProblemDetails>(response);
        Assert.Contains("key", problem!.Errors.Keys);
    }

    [Fact]
    public async Task Projects_are_ordered_by_name_ignoring_letter_case()
    {
        (await Client.PostAsJsonAsync("/api/projects", new { name = "zeta desk", key = "ZE" }, ApiFactory.Json)).EnsureSuccessStatusCode();
        (await Client.PostAsJsonAsync("/api/projects", new { name = "alpha desk", key = "AL" }, ApiFactory.Json)).EnsureSuccessStatusCode();

        var projects = await Client.GetFromJsonAsync<List<ProjectResponse>>("/api/projects", ApiFactory.Json);

        Assert.Equal(["alpha desk", "Support", "zeta desk"], projects!.Select(p => p.Name));
    }

    [Fact]
    public async Task Duplicate_key_created_between_the_check_and_the_insert_is_409()
    {
        var (client, clock, host) = HookedApp();
        using var _ = host;
        clock.Next = () => InAnotherRequest(async db =>
        {
            db.Projects.Add(new Project { Key = "RACE", Name = "First", CreatedAt = ApiFactory.Start.UtcDateTime });
            await db.SaveChangesAsync();
        });

        var response = await client.PostAsJsonAsync("/api/projects", new { name = "Second", key = "race" }, ApiFactory.Json);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task Comment_is_saved_even_if_the_ticket_is_edited_at_the_same_moment()
    {
        var ticket = await Client.CreateAsync();
        var (client, clock, host) = HookedApp();
        using var _ = host;
        clock.Next = () => InAnotherRequest(db =>
            db.Tickets.Where(t => t.Id == ticket.Id).ExecuteUpdateAsync(s => s.SetProperty(t => t.Version, t => t.Version + 1)));

        var response = await client.PostAsJsonAsync($"/api/tickets/{ticket.Id}/comments", new { text = "On it." }, ApiFactory.Json);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var after = await Client.GetTicketAsync(ticket.Id);
        Assert.Equal(ticket.Version + 1, after.Version);
        Assert.NotNull(after.FirstResponseAt);
    }

    [Fact]
    public async Task File_is_added_and_removed_even_if_the_ticket_is_edited_at_the_same_moment()
    {
        var ticket = await Client.CreateAsync();
        var (client, clock, host) = HookedApp();
        using var _ = host;
        void BumpVersionNextTime() => clock.Next = () => InAnotherRequest(db =>
            db.Tickets.Where(t => t.Id == ticket.Id).ExecuteUpdateAsync(s => s.SetProperty(t => t.Version, t => t.Version + 1)));

        BumpVersionNextTime();
        var added = await client.PostAsync($"/api/tickets/{ticket.Id}/attachments", Upload("log.txt"));
        var attachment = await ReadAsync<AttachmentResponse>(added);
        BumpVersionNextTime();
        var removed = await client.DeleteAsync($"/api/tickets/{ticket.Id}/attachments/{attachment!.Id}");

        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        var activity = await Client.GetStringAsync($"/api/tickets/{ticket.Id}/activity");
        Assert.Equal(2, activity.Split("\"attachment\"").Length - 1);
    }

    [Fact]
    public async Task File_limit_holds_when_another_upload_lands_after_the_count()
    {
        var ticket = await Client.CreateAsync();
        for (var i = 0; i < AttachmentRules.MaxPerTicket - 1; i++)
        {
            (await Client.PostAsync($"/api/tickets/{ticket.Id}/attachments", Upload($"file{i}.txt"))).EnsureSuccessStatusCode();
        }

        var (client, clock, host) = HookedApp();
        using var _ = host;
        clock.Next = () => InAnotherRequest(async db =>
        {
            db.Attachments.Add(new Attachment
            {
                TicketId = ticket.Id,
                FileName = "racer.txt",
                ContentType = "text/plain",
                Size = 1,
                Content = [1],
                UploadedBy = "Dana Lee",
                CreatedAt = ApiFactory.Start.UtcDateTime,
            });
            await db.SaveChangesAsync();
        });

        var response = await client.PostAsync($"/api/tickets/{ticket.Id}/attachments", Upload("one-too-many.txt"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(AttachmentRules.MaxPerTicket, await Factory.WithDbAsync(db => db.Attachments.CountAsync(a => a.TicketId == ticket.Id)));
    }
}
