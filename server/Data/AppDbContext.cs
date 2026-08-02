using Microsoft.EntityFrameworkCore;

namespace Algoceive.Server.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<EditorBuffer> EditorBuffers => Set<EditorBuffer>();

    public DbSet<HintTurn> HintTurns => Set<HintTurn>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<EditorBuffer>(entity =>
        {
            entity.HasKey(e => e.ProblemSlug);
            entity.Property(e => e.ProblemSlug).HasMaxLength(128);
            entity.Property(e => e.Code).IsRequired();
        });

        modelBuilder.Entity<HintTurn>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.ProblemSlug).HasMaxLength(128);
            entity.Property(e => e.Role).HasMaxLength(16);
            entity.Property(e => e.Level).HasMaxLength(16);
            entity.Property(e => e.Modifier).HasMaxLength(16);
            entity.Property(e => e.Text).IsRequired();

            // Every read is "the conversation for this problem, in order", so
            // that is the index.
            entity.HasIndex(e => new { e.ProblemSlug, e.Ordinal });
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

/// <summary>
/// One turn of the hint conversation for a problem. Persisted so that reloading
/// the page brings back the hints already earned, and so that asking for a
/// different explanation continues the same conversation rather than starting a
/// fresh one, which would throw away both the context and the prompt cache.
/// </summary>
/// <remarks>
/// Assistant turns store text only. The response also carried a render_scene
/// tool use block, but replaying that to the API would oblige us to replay a
/// matching tool result too, and the model gains nothing from re-reading a
/// scene it already drew. The scene is kept in <see cref="SceneJson"/> purely
/// so the panel can restore it, and is never sent back to the API.
/// </remarks>
public class HintTurn
{
    public int Id { get; set; }
    public required string ProblemSlug { get; set; }

    /// <summary>Position in the conversation, starting at 0.</summary>
    public int Ordinal { get; set; }

    /// <summary>"user" or "assistant".</summary>
    public required string Role { get; set; }

    public required string Text { get; set; }

    /// <summary>The hint level this turn belongs to. Set on both roles.</summary>
    public string? Level { get; set; }

    /// <summary>Set when this turn was a request to explain the level differently.</summary>
    public string? Modifier { get; set; }

    /// <summary>The validated scene, as the client receives it. Assistant turns only.</summary>
    public string? SceneJson { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
