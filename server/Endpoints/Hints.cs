using System.Text;
using System.Text.Json;
using Algoceive.Server.Data;
using Algoceive.Server.Models;
using Algoceive.Server.Services;
using Anthropic.Models.Messages;
using Microsoft.EntityFrameworkCore;

namespace Algoceive.Server.Endpoints;

public static class HintEndpoints
{
    /// <summary>Levels in unlock order. The client gates on this; the server records it.</summary>
    private static readonly string[] Levels = ["nudge", "approach", "pseudocode", "solution"];

    /// <summary>Ways to ask for the same level again.</summary>
    private static readonly Dictionary<string, string> Modifiers = new(StringComparer.Ordinal)
    {
        ["simpler"] = "Explain that again, simpler. Fewer moving parts, smaller words.",
        ["analogy"] = "Explain that again, starting from an everyday analogy.",
        ["visual"] = "Explain that again, leaning on the animation. Let the scene carry the argument.",
        ["formal"] = "Explain that again, formally. Precise terminology, invariants, and a complexity argument.",
    };

    /// <summary>
    /// Editor buffers are capped at 200 KB by the buffer endpoint, but that is
    /// far more than is useful to send as context, and every byte is billed.
    /// </summary>
    private const int MaxCodeContext = 12_000;

    /// <summary>
    /// How much history to replay. The first turn is always kept because it
    /// carries the problem statement; the rest is a sliding tail. In practice a
    /// problem never gets near this, so it exists to bound cost rather than to
    /// shape behaviour.
    /// </summary>
    private const int MaxReplayedTurns = 32;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static void MapHintEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/hint", StreamHint).WithName("StreamHint");

        var group = app.MapGroup("/api/problems/{slug}/hints");

        // Lets the panel come back to what was already earned after a reload,
        // rather than making the user pay for the same hints twice.
        group.MapGet("/", async (string slug, AppDbContext db, CancellationToken ct) =>
        {
            var turns = await db.HintTurns
                .AsNoTracking()
                .Where(t => t.ProblemSlug == slug && t.Role == "assistant")
                .OrderBy(t => t.Ordinal)
                .ToListAsync(ct);

            return Results.Ok(turns.Select(ToResponse).ToList());
        }).WithName("GetHints");

        group.MapDelete("/", async (string slug, AppDbContext db, CancellationToken ct) =>
        {
            await db.HintTurns.Where(t => t.ProblemSlug == slug).ExecuteDeleteAsync(ct);
            return Results.NoContent();
        }).WithName("ResetHints");

        // Records a committed hint as a conversation turn. The client could just
        // render the authored text and skip the server entirely, but then two
        // things break: the unlock ladder reads from this table, so progress
        // would vanish on reload, and a later "explain that again, simpler" would
        // reach Claude with no idea what it is simplifying.
        group.MapPost("/{level}", async (
            string slug,
            string level,
            ContentStore content,
            AppDbContext db,
            CancellationToken ct) =>
        {
            var problem = content.Find(slug);
            if (problem is null)
            {
                return Results.NotFound(new { error = $"No problem with slug '{slug}'." });
            }

            var authored = content.AuthoredHints(slug)
                .FirstOrDefault(h => string.Equals(h.Level, level, StringComparison.Ordinal));

            if (authored is null)
            {
                return Results.NotFound(
                    new { error = $"No authored '{level}' hint for '{slug}'." });
            }

            var history = await db.HintTurns
                .Where(t => t.ProblemSlug == slug)
                .OrderBy(t => t.Ordinal)
                .ToListAsync(ct);

            // Reading a level twice is a re-click, not a second hint. Hand back
            // what was already recorded so the panel stays idempotent.
            var existing = history.FirstOrDefault(t =>
                t.Role == "assistant" && t.Level == level && t.Modifier is null);

            if (existing is not null)
            {
                return Results.Ok(ToResponse(existing));
            }

            var prompt = BuildUserTurn(
                problem,
                new HintRequest(slug, level, null, null),
                isFirstTurn: history.Count == 0);

            var scene = authored.Scene;
            await Persist(
                db,
                new HintRequest(slug, level, null, null),
                prompt,
                authored.Text,
                scene,
                history.Count,
                ct);

            return Results.Ok(new HintResponse(level, null, authored.Text, scene, DateTimeOffset.UtcNow));
        }).WithName("ReadAuthoredHint");
    }

    private static async Task<IResult> StreamHint(
        HintRequest request,
        HttpContext http,
        ContentStore content,
        AppDbContext db,
        ClaudeClient claude,
        IConfiguration configuration,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var problem = content.Find(request.Slug);
        if (problem is null)
        {
            return Results.NotFound(new { error = $"No problem with slug '{request.Slug}'." });
        }

        if (!Levels.Contains(request.Level, StringComparer.Ordinal))
        {
            return Results.BadRequest(new { error = $"Unknown hint level '{request.Level}'." });
        }

        if (request.Modifier is { } modifier && !Modifiers.ContainsKey(modifier))
        {
            return Results.BadRequest(new { error = $"Unknown modifier '{modifier}'." });
        }

        if (!HasApiKey(configuration))
        {
            // Phases 0 and 1 run without a key, so reaching here with none is a
            // setup step the user has not done yet, not a bug. Say which one.
            return Results.Json(
                new
                {
                    error = "No Anthropic API key is configured. "
                        + "Run: cd server && dotnet user-secrets set \"Anthropic:ApiKey\" \"your-key-here\"",
                },
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        var history = await db.HintTurns
            .Where(t => t.ProblemSlug == request.Slug)
            .OrderBy(t => t.Ordinal)
            .ToListAsync(ct);

        var prompt = BuildUserTurn(problem, request, isFirstTurn: history.Count == 0);
        var conversation = BuildConversation(history, prompt);

        var logger = loggerFactory.CreateLogger("Algoceive.Server.Endpoints.Hints");
        var sse = new SseWriter(http.Response);
        await sse.OpenAsync(ct);

        var prose = new StringBuilder();
        Scene? scene = null;

        try
        {
            await foreach (var hintEvent in claude.StreamAsync(conversation, ct))
            {
                switch (hintEvent)
                {
                    case HintEvent.Text(var value):
                        prose.Append(value);
                        await sse.SendAsync("text", new { text = value }, ct);
                        break;

                    case HintEvent.SceneReady(var value):
                        scene = value;
                        await sse.SendAsync("scene", value, ct);
                        break;

                    case HintEvent.Usage usage:
                        // Surfaced rather than only logged: a cacheRead of zero
                        // on a follow up means the cached prefix broke, which is
                        // the one cost failure worth noticing immediately.
                        logger.LogInformation(
                            "Hint {Slug}/{Level}: in {In}, out {Out}, cache read {Read}, cache write {Write}.",
                            request.Slug, request.Level, usage.Input, usage.Output, usage.CacheRead, usage.CacheWrite);
                        await sse.SendAsync("usage", usage, ct);
                        break;
                }
            }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // The user navigated away or hit stop. Nothing to report and
            // nothing to persist, since a half streamed hint is not worth
            // restoring on reload.
            return Results.Empty;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Hint request failed for {Slug}/{Level}.", request.Slug, request.Level);

            // The headers are long gone by now, so the only way to report this
            // is in the stream itself.
            await sse.SendAsync("error", new { error = "The hint request failed. Try again." }, ct);
            return Results.Empty;
        }

        await Persist(db, request, prompt, prose.ToString(), scene, history.Count, ct);
        await sse.SendAsync("done", new { }, ct);

        return Results.Empty;
    }

    private static bool HasApiKey(IConfiguration configuration) =>
        !string.IsNullOrWhiteSpace(configuration["Anthropic:ApiKey"])
        || !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ANTHROPIC_API_KEY"));

    /// <summary>
    /// Problem context goes in the first user turn rather than the system
    /// prompt, because the system prompt is the cached prefix and interpolating
    /// a problem into it would give every problem its own cache entry.
    /// </summary>
    private static string BuildUserTurn(Problem problem, HintRequest request, bool isFirstTurn)
    {
        var turn = new StringBuilder();

        if (isFirstTurn)
        {
            turn.AppendLine("<problem>");
            turn.AppendLine($"Title: {problem.Title}");
            turn.AppendLine($"Pattern: {problem.Pattern}");
            turn.AppendLine($"Difficulty: {problem.Difficulty}");
            turn.AppendLine();
            turn.AppendLine(problem.Statement);

            if (problem.Examples.Count > 0)
            {
                turn.AppendLine();
                turn.AppendLine("Examples:");
                foreach (var example in problem.Examples)
                {
                    turn.AppendLine($"  Input: {example.Input}");
                    turn.AppendLine($"  Output: {example.Output}");
                    if (!string.IsNullOrWhiteSpace(example.Explanation))
                    {
                        turn.AppendLine($"  {example.Explanation}");
                    }
                }
            }

            if (problem.Constraints.Count > 0)
            {
                turn.AppendLine();
                turn.AppendLine("Constraints:");
                foreach (var constraint in problem.Constraints)
                {
                    turn.AppendLine($"  {constraint}");
                }
            }

            var parameters = string.Join(", ", problem.Solution.Parameters.Select(p => $"{p.Type} {p.Name}"));
            turn.AppendLine();
            turn.AppendLine($"Signature: public {problem.Solution.ReturnType} {problem.Solution.Method}({parameters})");
            turn.AppendLine("</problem>");
            turn.AppendLine();
        }

        // Unchanged starter code says nothing about their thinking, and asking
        // the model to ignore it costs more than not sending it.
        var code = request.Code?.Trim();
        if (!string.IsNullOrEmpty(code) && code != problem.StarterCode.Trim())
        {
            turn.AppendLine("<editor>");
            turn.AppendLine(code.Length > MaxCodeContext ? code[..MaxCodeContext] : code);
            turn.AppendLine("</editor>");
            turn.AppendLine();
        }

        turn.Append(request.Modifier is { } modifier
            ? Modifiers[modifier]
            : $"Give me the {request.Level} hint.");

        return turn.ToString();
    }

    private static List<MessageParam> BuildConversation(List<HintTurn> history, string prompt)
    {
        var replayed = history.Count <= MaxReplayedTurns
            ? history
            // Keep the first turn regardless: it is the one carrying the
            // problem statement, and dropping it strands everything after it.
            : [history[0], .. history.Skip(history.Count - (MaxReplayedTurns - 1))];

        var conversation = replayed
            .Select(turn => new MessageParam
            {
                Role = turn.Role == "assistant" ? Role.Assistant : Role.User,
                Content = turn.Text,
            })
            .ToList();

        conversation.Add(new MessageParam { Role = Role.User, Content = prompt });
        return conversation;
    }

    private static async Task Persist(
        AppDbContext db,
        HintRequest request,
        string prompt,
        string prose,
        Scene? scene,
        int nextOrdinal,
        CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;

        db.HintTurns.Add(new HintTurn
        {
            ProblemSlug = request.Slug,
            Ordinal = nextOrdinal,
            Role = "user",
            Text = prompt,
            Level = request.Level,
            Modifier = request.Modifier,
            CreatedAt = now,
        });

        db.HintTurns.Add(new HintTurn
        {
            ProblemSlug = request.Slug,
            Ordinal = nextOrdinal + 1,
            Role = "assistant",
            Text = prose,
            Level = request.Level,
            Modifier = request.Modifier,
            SceneJson = scene is null ? null : JsonSerializer.Serialize(scene, Json),
            CreatedAt = now,
        });

        // The cancellation token is deliberately not passed here. The stream is
        // finished, the tokens are already paid for, and losing the record to a
        // client that disconnected a moment too early would be a waste.
        await db.SaveChangesAsync(CancellationToken.None);
    }

    private static HintResponse ToResponse(HintTurn turn) => new(
        turn.Level ?? "nudge",
        turn.Modifier,
        turn.Text,
        turn.SceneJson is null ? null : JsonSerializer.Deserialize<Scene>(turn.SceneJson, Json),
        turn.CreatedAt);
}

public record HintRequest(string Slug, string Level, string? Code, string? Modifier);

public record HintResponse(
    string Level,
    string? Modifier,
    string Text,
    Scene? Scene,
    DateTimeOffset CreatedAt);
