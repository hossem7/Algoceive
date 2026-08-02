using System.Text.Json.Nodes;

namespace Algoceive.Server.Models;

/// <summary>
/// A hint written once and committed to content/hints, rather than generated per
/// request.
/// </summary>
/// <remarks>
/// The four levels say the same thing to every reader — Two Sum's nudge does not
/// depend on who is asking — so paying Claude to reproduce them per request buys
/// nothing but latency and cost. Committed hints are free, instant, reviewable,
/// and fixable by editing a file.
///
/// What is genuinely per reader is "explain that again, differently", so the
/// regeneration modifiers still go to Claude. A file cannot know which part of
/// an explanation missed.
/// </remarks>
public record AuthoredHint
{
    public required string Level { get; init; }

    /// <summary>Markdown, same as a generated hint's prose.</summary>
    public required string Text { get; init; }

    /// <summary>
    /// Validated at startup through the same <see cref="Services.SceneValidator"/>
    /// the Claude path uses, so an authored scene cannot be shaped in a way a
    /// generated one could not.
    /// </summary>
    public Scene? Scene { get; init; }
}

/// <summary>
/// The on-disk shape of one content/hints file. The scene stays a raw node until
/// SceneValidator has clamped it, which is also what turns a hand edited index
/// into a warning rather than a broken frame.
/// </summary>
public record AuthoredHintFile
{
    public required string Slug { get; init; }
    public IReadOnlyList<AuthoredHintEntry> Hints { get; init; } = [];
}

public record AuthoredHintEntry
{
    public required string Level { get; init; }
    public required string Text { get; init; }
    public JsonNode? Scene { get; init; }
}
