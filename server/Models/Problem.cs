using System.Text.Json.Nodes;

namespace Algoceive.Server.Models;

/// <summary>
/// One entry from content/problems. The shape is documented in content/README.md.
/// Fields the runner needs (tests, supportTypes, traceMapping) are carried from
/// Phase 1 even though nothing executes them until Phase 3 and 4.
/// </summary>
public record Problem
{
    public required string Slug { get; init; }
    public required string Title { get; init; }
    public required string Difficulty { get; init; }
    public required string Pattern { get; init; }
    public int? LeetcodeId { get; init; }

    public required string Statement { get; init; }
    public IReadOnlyList<Example> Examples { get; init; } = [];
    public IReadOnlyList<string> Constraints { get; init; } = [];

    public required SolutionSignature Solution { get; init; }
    public IReadOnlyList<string> SupportTypes { get; init; } = [];
    public required string StarterCode { get; init; }

    public IReadOnlyList<TestCase> Tests { get; init; } = [];
    public string Compare { get; init; } = "exact";

    /// <summary>Phase 4 only. Kept as a node because each sceneType has its own shape.</summary>
    public JsonNode? TraceMapping { get; init; }
}

public record Example(string Input, string Output, string? Explanation = null);

public record SolutionSignature(
    string Method,
    string ReturnType,
    IReadOnlyList<Parameter> Parameters);

public record Parameter(string Name, string Type);

/// <summary>
/// Args and Expected hold raw JSON values rather than C# literals, so the client
/// can render them and the Phase 3 harness can deserialize them into the types
/// declared by <see cref="SolutionSignature.Parameters"/>.
/// </summary>
public record TestCase(string Name, JsonArray Args, JsonNode? Expected);

/// <summary>The lighter shape returned by the list endpoint.</summary>
public record ProblemSummary(
    string Slug,
    string Title,
    string Difficulty,
    string Pattern,
    int? LeetcodeId);

/// <summary>An entry from content/patterns.json. Named to avoid colliding with
/// <see cref="Problem.Pattern"/>, which holds the id rather than the record.</summary>
public record PatternMeta(string Id, string Title, string Blurb, int Order);

/// <summary>A pattern together with the problems that belong to it, in list order.</summary>
public record PatternGroup(
    string Id,
    string Title,
    string Blurb,
    int Order,
    IReadOnlyList<ProblemSummary> Problems);
