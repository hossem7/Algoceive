using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Algoceive.Server.Models;
using Anthropic;
using Anthropic.Models.Messages;

namespace Algoceive.Server.Services;

/// <summary>One thing worth sending to the client mid response.</summary>
public abstract record HintEvent
{
    /// <summary>A chunk of prose, in order. The panel appends these as they land.</summary>
    public sealed record Text(string Value) : HintEvent;

    /// <summary>The validated animation. At most one per response.</summary>
    public sealed record SceneReady(Scene Scene) : HintEvent;

    /// <summary>
    /// Token accounting for the finished response. CacheRead being zero on a
    /// second request means the cached prefix was invalidated and the cost model
    /// is broken, so this is worth surfacing rather than only logging.
    /// </summary>
    public sealed record Usage(long Input, long Output, long CacheRead, long CacheWrite) : HintEvent;
}

/// <summary>
/// Wraps the one call this app makes to Claude: stream a hint, and pick the
/// render_scene tool use out of the same response.
/// </summary>
public sealed class ClaudeClient(AnthropicClient client, ILogger<ClaudeClient> logger)
{
    /// <summary>
    /// Sonnet 5 rather than Opus 5, at roughly 40% of the cost for work this
    /// well specified. The swap is only this line: Sonnet 5 takes the same
    /// adaptive thinking, the same effort ladder, and the same strict tool.
    /// </summary>
    /// <remarks>
    /// Its minimum cacheable prefix is 1024 tokens and the tutor prompt is
    /// comfortably above that, so the cached prefix still works. Haiku 4.5
    /// would not: its minimum is 4096, which the prompt is under, so caching
    /// would silently stop rather than fail loudly.
    /// </remarks>
    private const string Model = "claude-sonnet-5";

    /// <summary>
    /// Room for a solution level answer with a full C# listing and a twenty
    /// step scene, plus the thinking that precedes both.
    /// </summary>
    private const int MaxTokens = 8000;

    public async IAsyncEnumerable<HintEvent> StreamAsync(
        IReadOnlyList<MessageParam> conversation,
        [EnumeratorCancellation] CancellationToken ct)
    {
        var parameters = new MessageCreateParams
        {
            Model = Model,
            MaxTokens = MaxTokens,
            Thinking = new ThinkingConfigAdaptive(),
            // Hints are a bounded, well specified task. Medium keeps them fast
            // enough that the panel feels responsive; the quality ceiling is
            // set by the prompt, not by thinking longer.
            OutputConfig = new OutputConfig { Effort = Effort.Medium },
            System = new List<TextBlockParam>
            {
                new() { Text = TutorPrompt.Text, CacheControl = new CacheControlEphemeral() },
            },
            Tools = [SceneTool.Definition],
            Messages = [.. conversation],
        };

        // Tool input arrives as a run of partial JSON fragments keyed by content
        // block index, so it has to be reassembled before it can be parsed.
        var pending = new Dictionary<long, StringBuilder>();
        long inputTokens = 0, cacheRead = 0, cacheWrite = 0;

        await foreach (var streamEvent in client.Messages.CreateStreaming(parameters, cancellationToken: ct))
        {
            if (streamEvent.TryPickStart(out var start))
            {
                var usage = start.Message.Usage;
                inputTokens = usage.InputTokens;
                cacheRead = usage.CacheReadInputTokens ?? 0;
                cacheWrite = usage.CacheCreationInputTokens ?? 0;
                continue;
            }

            if (streamEvent.TryPickContentBlockStart(out var blockStart))
            {
                if (blockStart.ContentBlock.TryPickToolUse(out var toolUse) && toolUse.Name == SceneTool.Name)
                {
                    pending[blockStart.Index] = new StringBuilder();
                }

                continue;
            }

            if (streamEvent.TryPickContentBlockDelta(out var blockDelta))
            {
                if (blockDelta.Delta.TryPickText(out var text))
                {
                    yield return new HintEvent.Text(text.Text);
                }
                else if (blockDelta.Delta.TryPickInputJson(out var json)
                    && pending.TryGetValue(blockDelta.Index, out var buffer))
                {
                    buffer.Append(json.PartialJson);
                }

                continue;
            }

            if (streamEvent.TryPickContentBlockStop(out var blockStop)
                && pending.Remove(blockStop.Index, out var complete))
            {
                if (ParseScene(complete.ToString()) is { } scene)
                {
                    yield return new HintEvent.SceneReady(scene);
                }

                continue;
            }

            if (streamEvent.TryPickDelta(out var messageDelta))
            {
                yield return new HintEvent.Usage(
                    inputTokens,
                    messageDelta.Usage.OutputTokens,
                    cacheRead,
                    cacheWrite);
            }
        }
    }

    /// <summary>
    /// Returns null when the scene is unusable, which leaves the prose to stand
    /// on its own. A hint without an animation is worse than one with; a hint
    /// replaced by an error is worse than either.
    /// </summary>
    private Scene? ParseScene(string json)
    {
        try
        {
            if (!SceneValidator.TryValidate(JsonSerializer.Deserialize<System.Text.Json.Nodes.JsonNode>(json),
                    out var scene, out var notes))
            {
                logger.LogWarning("Discarded a scene: {Notes}", string.Join("; ", notes));
                return null;
            }

            if (notes.Count > 0)
            {
                // The scene still renders, but a clamp means the animation and
                // the caption may now disagree, which is worth knowing about.
                logger.LogInformation("Clamped a scene: {Notes}", string.Join("; ", notes));
            }

            return scene;
        }
        catch (JsonException ex)
        {
            logger.LogWarning(ex, "render_scene input did not parse as JSON.");
            return null;
        }
    }
}
