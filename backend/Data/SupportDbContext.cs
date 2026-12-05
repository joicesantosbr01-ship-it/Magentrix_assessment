using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using SupportDashboard.Api.Contracts;
using SupportDashboard.Api.Domain;

namespace SupportDashboard.Api.Data;

public class SupportDbContext(DbContextOptions<SupportDbContext> options) : DbContext(options)
{
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<Sprint> Sprints => Set<Sprint>();
    public DbSet<Ticket> Tickets => Set<Ticket>();
    public DbSet<Comment> Comments => Set<Comment>();
    public DbSet<TicketEvent> TicketEvents => Set<TicketEvent>();
    public DbSet<Attachment> Attachments => Set<Attachment>();

    /// <summary>Unicode-aware lower-casing inside a query; see <see cref="UnicodeLowerInterceptor"/>.</summary>
    [DbFunction(UnicodeLowerInterceptor.Name, IsBuiltIn = true)]
    public static string UnicodeLower(string value) => throw new NotSupportedException("Only usable in a database query.");

    protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder) =>
        optionsBuilder.AddInterceptors(UnicodeLowerInterceptor.Instance);

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Project>(project =>
        {
            project.Property(p => p.Key).HasMaxLength(ProjectRules.KeyMax).IsRequired();
            project.Property(p => p.Name).HasMaxLength(ProjectRules.NameMax).IsRequired();
            project.HasIndex(p => p.Key).IsUnique();

            project.HasMany(p => p.Tickets).WithOne(t => t.Project!)
                .HasForeignKey(t => t.ProjectId).OnDelete(DeleteBehavior.Restrict);
            project.HasMany(p => p.Sprints).WithOne(s => s.Project!)
                .HasForeignKey(s => s.ProjectId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Sprint>(sprint =>
        {
            sprint.Property(s => s.Name).HasMaxLength(SprintRules.NameMax).IsRequired();
            sprint.Property(s => s.Goal).HasMaxLength(SprintRules.GoalMax);

            sprint.HasMany(s => s.Tickets).WithOne(t => t.Sprint)
                .HasForeignKey(t => t.SprintId).OnDelete(DeleteBehavior.SetNull);

            // The database itself refuses a second active sprint, so two simultaneous "start" requests cannot both win.
            sprint.HasIndex(s => s.ProjectId).HasFilter("\"State\" = 1").IsUnique()
                .HasDatabaseName("IX_Sprints_OneActivePerProject");
            sprint.HasIndex(s => new { s.ProjectId, s.State });
        });

        modelBuilder.Entity<Ticket>(ticket =>
        {
            ticket.Property(t => t.Title).HasMaxLength(120).IsRequired();
            ticket.Property(t => t.Description).HasMaxLength(5000).IsRequired();
            ticket.Property(t => t.CustomerName).HasMaxLength(100).IsRequired();
            ticket.Property(t => t.CustomerEmail).HasMaxLength(254).IsRequired();
            ticket.Property(t => t.Assignee).HasMaxLength(100);
            ticket.Property(t => t.Version).IsConcurrencyToken();

            ticket.HasMany(t => t.Comments).WithOne(c => c.Ticket!)
                .HasForeignKey(c => c.TicketId).OnDelete(DeleteBehavior.Cascade);
            ticket.HasMany(t => t.Events).WithOne(e => e.Ticket!)
                .HasForeignKey(e => e.TicketId).OnDelete(DeleteBehavior.Cascade);
            ticket.HasMany(t => t.Attachments).WithOne(a => a.Ticket!)
                .HasForeignKey(a => a.TicketId).OnDelete(DeleteBehavior.Cascade);

            ticket.HasIndex(t => new { t.ProjectId, t.Status });
            ticket.HasIndex(t => t.SprintId);
            ticket.HasIndex(t => t.Status);
            ticket.HasIndex(t => t.Priority);
            ticket.HasIndex(t => new { t.ProjectId, t.Type });
            ticket.HasIndex(t => t.CreatedAt);
            ticket.HasIndex(t => t.ResponseDueAt);
        });

        modelBuilder.Entity<Comment>(comment =>
        {
            comment.Property(c => c.Text).HasMaxLength(2000).IsRequired();
            comment.Property(c => c.Author).HasMaxLength(100).IsRequired();
            comment.HasIndex(c => new { c.TicketId, c.CreatedAt });
        });

        modelBuilder.Entity<Attachment>(attachment =>
        {
            attachment.Property(a => a.FileName).HasMaxLength(AttachmentRules.FileNameMax).IsRequired();
            attachment.Property(a => a.ContentType).HasMaxLength(100).IsRequired();
            attachment.Property(a => a.UploadedBy).HasMaxLength(100).IsRequired();
            attachment.HasIndex(a => a.TicketId);
        });

        modelBuilder.Entity<TicketEvent>(ev =>
        {
            ev.Property(e => e.Field).HasMaxLength(40).IsRequired();
            ev.Property(e => e.FromValue).HasMaxLength(200);
            ev.Property(e => e.ToValue).HasMaxLength(200);
            ev.Property(e => e.Actor).HasMaxLength(100).IsRequired();
            ev.HasIndex(e => new { e.TicketId, e.CreatedAt });
        });
    }

    /// <summary>
    /// SQLite has no time zone type, so values come back with Kind=Unspecified. Every timestamp in this app
    /// is UTC; marking them as such on read makes them serialize with a trailing "Z".
    /// </summary>
    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<DateTime?>().HaveConversion<NullableUtcDateTimeConverter>();
    }

    private sealed class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
        v => v.Kind == DateTimeKind.Utc ? v : v.ToUniversalTime(),
        v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    private sealed class NullableUtcDateTimeConverter() : ValueConverter<DateTime?, DateTime?>(
        v => v.HasValue ? (v.Value.Kind == DateTimeKind.Utc ? v : v.Value.ToUniversalTime()) : v,
        v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);
}
