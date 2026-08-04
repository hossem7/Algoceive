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

    /// <summary>
    /// Links between entries of <see cref="Data"/>, by index. Empty for the
    /// linear scene types.
    /// </summary>
    /// <remarks>
    /// This is the flat adjacency list the structured output rules force: trees
    /// and graphs cannot be nested objects, so a node is an index into Data and
    /// its children are edges out of it. Tree layout is derived rather than
    /// authored — the renderer walks the edges from the root.
    /// </remarks>
    public IReadOnlyList<Edge> Edges { get; init; } = [];

    /// <summary>
    /// Row width for the two dimensional scene types, which read Data row major.
    /// 0 for everything else.
    /// </summary>
    public int Columns { get; init; }

    public IReadOnlyList<Step> Steps { get; init; } = [];
}

/// <summary>A directed link from one index of <see cref="Scene.Data"/> to another.</summary>
/// <remarks>
/// Directed even for undirected graphs, because a renderer that draws an arrow
/// can always draw a plain line, and the reverse is not true. <paramref name="Label"/>
/// carries a weight or a name, and is empty when the edge needs neither.
/// </remarks>
public record Edge(int From, int To, string Label = "");

/// <summary>
/// One frame. Every field is present and non-null so the tool schema can be
/// strict, which makes the input schema valid by construction. Absence is
/// encoded as a sentinel rather than null: -1 for indices, 0 for line numbers.
/// </summary>
public record Step
{
    public string Caption { get; init; } = "";

    /// <summary>
    /// What the structure holds on this frame, replacing <see cref="Scene.Data"/>
    /// when non-empty. Empty means the contents did not change.
    /// </summary>
    /// <remarks>
    /// An array's contents are fixed and only the annotations move, which is why
    /// Data alone carried the first two renderers. A stack pushes and pops, a DP
    /// table fills in, and a linked list rewires — for those the values are the
    /// thing being animated, so a frame needs to be able to state its own.
    ///
    /// Indices in Highlight, Pointers and the window are into whichever of the
    /// two is in force for this frame.
    /// </remarks>
    public IReadOnlyList<string> Cells { get; init; } = [];

    /// <summary>Indices into this frame's cells to emphasise.</summary>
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
