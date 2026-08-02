using Microsoft.EntityFrameworkCore;

namespace Algoviz.Server.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<EditorBuffer> EditorBuffers => Set<EditorBuffer>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<EditorBuffer>(entity =>
        {
            entity.HasKey(e => e.ProblemSlug);
            entity.Property(e => e.ProblemSlug).HasMaxLength(128);
            entity.Property(e => e.Code).IsRequired();
        });
    }
}

/// <summary>
/// Whatever the user last had in the editor for a problem. There are no user
/// accounts, this runs locally against one SQLite file, so the slug alone is
/// the key. If accounts ever arrive this gains a composite key with a user id.
/// </summary>
public class EditorBuffer
{
    public required string ProblemSlug { get; set; }
    public required string Code { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}
