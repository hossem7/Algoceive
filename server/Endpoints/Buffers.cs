using Algoceive.Server.Data;
using Algoceive.Server.Services;
using Microsoft.EntityFrameworkCore;

namespace Algoceive.Server.Endpoints;

public static class BufferEndpoints
{
    /// <summary>
    /// Roughly 200 KB of source. Far beyond any real solution, but the editor
    /// autosaves on a timer and this is an unauthenticated local endpoint, so
    /// it should not accept unbounded writes.
    /// </summary>
    private const int MaxCodeLength = 200_000;

    public static void MapBufferEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/problems/{slug}/buffer");

        group.MapGet("/", async (string slug, AppDbContext db, CancellationToken ct) =>
        {
            var buffer = await db.EditorBuffers
                .AsNoTracking()
                .FirstOrDefaultAsync(b => b.ProblemSlug == slug, ct);

            // No saved buffer is a normal state, not an error. The client falls
            // back to the problem's starter code when it sees this.
            return buffer is null
                ? Results.NoContent()
                : Results.Ok(new BufferResponse(buffer.Code, buffer.UpdatedAt));
        }).WithName("GetBuffer");

        group.MapPut("/", async (
            string slug,
            BufferRequest request,
            ContentStore content,
            AppDbContext db,
            CancellationToken ct) =>
        {
            if (content.Find(slug) is null)
            {
                return Results.NotFound(new { error = $"No problem with slug '{slug}'." });
            }

            if (request.Code.Length > MaxCodeLength)
            {
                return Results.BadRequest(new { error = $"Code exceeds {MaxCodeLength} characters." });
            }

            var buffer = await db.EditorBuffers.FirstOrDefaultAsync(b => b.ProblemSlug == slug, ct);
            var updatedAt = DateTimeOffset.UtcNow;

            if (buffer is null)
            {
                db.EditorBuffers.Add(new EditorBuffer
                {
                    ProblemSlug = slug,
                    Code = request.Code,
                    UpdatedAt = updatedAt,
                });
            }
            else
            {
                buffer.Code = request.Code;
                buffer.UpdatedAt = updatedAt;
            }

            await db.SaveChangesAsync(ct);
            return Results.Ok(new BufferResponse(request.Code, updatedAt));
        }).WithName("SaveBuffer");

        group.MapDelete("/", async (string slug, AppDbContext db, CancellationToken ct) =>
        {
            await db.EditorBuffers
                .Where(b => b.ProblemSlug == slug)
                .ExecuteDeleteAsync(ct);

            return Results.NoContent();
        }).WithName("ResetBuffer");
    }
}

public record BufferRequest(string Code);

public record BufferResponse(string Code, DateTimeOffset UpdatedAt);
