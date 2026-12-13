using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc.ModelBinding.Metadata;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using SupportDashboard.Api.Data;
using SupportDashboard.Api.Errors;
using SupportDashboard.Api.Infrastructure;
using SupportDashboard.Api.Services;

var builder = WebApplication.CreateBuilder(args);

const string DevCorsPolicy = "DevCors";

builder.Services.AddControllers(options =>
    {
        // Field errors are keyed by the JSON name ("customerEmail"), like the errors the services raise.
        options.ModelMetadataDetailsProviders.Add(new SystemTextJsonValidationMetadataProvider());
        options.ModelBinderProviders.Insert(0, new StrictEnumModelBinderProvider());
        options.Filters.Add(new ProblemJsonContentTypeFilter());
    })
    .ConfigureApiBehaviorOptions(options => options.InvalidModelStateResponseFactory = ValidationErrors.Response)
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false));
    });

builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ProblemDetailsExceptionHandler>();

builder.Services.AddDbContext<SupportDbContext>(options =>
    options.UseSqlite(ResolveConnectionString(builder.Configuration, builder.Environment)));

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<ICurrentUser, MockCurrentUser>();
builder.Services.AddScoped<ActivityRecorder>();
builder.Services.AddScoped<IProjectService, ProjectService>();
builder.Services.AddScoped<ITicketService, TicketService>();
builder.Services.AddScoped<ICommentService, CommentService>();
builder.Services.AddScoped<IAttachmentService, AttachmentService>();
builder.Services.AddScoped<ILabelService, LabelService>();
builder.Services.AddScoped<IDashboardService, DashboardService>();
builder.Services.AddScoped<ICustomerService, CustomerService>();

builder.Services.AddCors(options =>
{
    options.AddPolicy(DevCorsPolicy, policy =>
    {
        policy.WithOrigins("http://localhost:5173")
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseLocalOriginGuard();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "Support Dashboard API");
        options.DocumentTitle = "Support Dashboard API";
    });
    app.UseCors(DevCorsPolicy);
}

app.MapControllers();

InitializeDatabase(app);

app.Run();

static string ResolveConnectionString(IConfiguration configuration, IWebHostEnvironment environment)
{
    var connectionString = configuration.GetConnectionString("SupportDesk")
        ?? throw new InvalidOperationException("Connection string 'SupportDesk' is missing.");

    // A relative SQLite path would depend on the directory the app was started from;
    // anchor it to the project folder so `dotnet run` always uses the same file.
    var csb = new SqliteConnectionStringBuilder(connectionString);
    if (csb.DataSource != ":memory:" && !Path.IsPathRooted(csb.DataSource))
    {
        csb.DataSource = Path.Combine(environment.ContentRootPath, csb.DataSource);
    }
    return csb.ToString();
}

static void InitializeDatabase(WebApplication app)
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<SupportDbContext>();
    db.Database.EnsureCreated();

    if (app.Configuration.GetValue("Database:Seed", defaultValue: true))
    {
        SeedData.EnsureSeeded(db, scope.ServiceProvider.GetRequiredService<TimeProvider>());
    }
}

/// <summary>Exposed so integration tests can host the app with WebApplicationFactory.</summary>
public partial class Program;
