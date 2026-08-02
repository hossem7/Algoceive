namespace Algoceive.Server.Models;

/// <summary>
/// One animation. Produced by Claude through the render_scene tool now, and by
/// the Phase 4 tracer from the user's own C# later. Both paths go through
/// <see cref="Services.SceneValidator"/> before a scene reaches the client.
/// </summary>
/// <remarks>
/// The shape is deliberately flat. Claude's structured output rules do not
/// support recursive schemas, so trees and graphs will be flat node arrays with
/// index references rather than nested objects. Keeping every sceneType in one
/// record means one tool schema and one validator.
/// </remarks>
public record Scene
{
    public required string SceneType { get; init; }
    public required string Title { get; init; }

    /// <summary>
    /// The collection being visualised, as display labels. Strings rather than
    /// numbers because the same renderer draws characters, numbers and node
    /// labels, and the renderer only ever needs something to print.
    /// </summary>
    public IReadOnlyList<string> Data { get; init; } = [];

    public IReadOnlyList<Step> Steps { get; init; } = [];
}

/// <summary>
/// One frame. Every field is present and non-null so the tool schema can be
/// strict, which makes the input schema valid by construction. Absence is
/// encoded as a sentinel rather than null: -1 for indices, 0 for line numbers.
/// </summary>
public record Step
{
    public string Caption { get; init; } = "";

    /// <summary>Indices into <see cref="Scene.Data"/> to emphasise.</summary>
    public IReadOnlyList<int> Highlight { get; init; } = [];

    public IReadOnlyList<Pointer> Pointers { get; init; } = [];

    /// <summary>Named values shown beside the frame, already formatted.</summary>
    public IReadOnlyList<Variable> Vars { get; init; } = [];

    /// <summary>Inclusive window bounds. -1 on both when there is no window.</summary>
    public int WindowStart { get; init; } = -1;
    public int WindowEnd { get; init; } = -1;

    /// <summary>1-based line in the hint's code block. 0 means no line.</summary>
    public int CodeLine { get; init; }
}

public record Pointer(string Name, int Index);

public record Variable(string Name, string Value);
