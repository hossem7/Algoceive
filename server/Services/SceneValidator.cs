using System.Text.Json;
using System.Text.Json.Nodes;
using Algoceive.Server.Models;

namespace Algoceive.Server.Services;

/// <summary>
/// Turns the raw render_scene tool input into a scene the client can animate.
/// </summary>
/// <remarks>
/// Two constraints from the structured output rules make this necessary. The
/// tool schema can guarantee types and required fields, but the API does not
/// enforce numeric or length constraints, so nothing stops a scene from
/// pointing at index 12 of a four element array.
///
/// The policy is to clamp rather than throw. A hint panel that renders a
/// slightly wrong frame is a far better outcome than one that renders an error,
/// and the alternative failure mode is a whole hint lost to one bad index.
/// The only rejections are scenes with nothing to draw.
/// </remarks>
public static class SceneValidator
{
    /// <summary>Renderers the client actually has. Anything else falls back to array.</summary>
    private static readonly HashSet<string> KnownSceneTypes =
        new(StringComparer.Ordinal) { "array", "slidingWindow" };

    private const string FallbackSceneType = "array";

    // Bounds sized to what stays legible in the panel rather than to any
    // technical limit. A 200 element array is not a teaching visual.
    public const int MaxData = 64;
    public const int MaxSteps = 120;
    public const int MaxPointers = 6;
    public const int MaxVars = 8;

    private const int MaxTitleLength = 120;
    private const int MaxCaptionLength = 240;
    private const int MaxLabelLength = 12;
    private const int MaxNameLength = 24;
    private const int MaxValueLength = 48;

    private static readonly JsonSerializerOptions ParseOptions = new(JsonSerializerDefaults.Web);

    /// <summary>
    /// Parses and clamps a tool input. Returns false only when the result would
    /// have nothing to render, in which case the caller drops the scene and
    /// lets the prose stand on its own.
    /// </summary>
    public static bool TryValidate(
        IReadOnlyDictionary<string, JsonElement> input,
        out Scene scene,
        out IReadOnlyList<string> notes)
    {
        var node = new JsonObject();
        foreach (var (key, value) in input)
        {
            node[key] = JsonSerializer.SerializeToNode(value, ParseOptions);
        }

        return TryValidate(node, out scene, out notes);
    }

    /// <inheritdoc cref="TryValidate(IReadOnlyDictionary{string, JsonElement}, out Scene, out IReadOnlyList{string})"/>
    public static bool TryValidate(JsonNode? input, out Scene scene, out IReadOnlyList<string> notes)
    {
        var problems = new List<string>();
        scene = null!;
        notes = problems;

        Scene? raw;
        try
        {
            raw = input.Deserialize<Scene>(ParseOptions);
        }
        catch (JsonException ex)
        {
            problems.Add($"Scene input was not valid JSON for the schema: {ex.Message}");
            return false;
        }

        if (raw is null)
        {
            problems.Add("Scene input was null.");
            return false;
        }

        var data = Clamp(raw.Data, MaxData, problems, "data", label => Truncate(label, MaxLabelLength));
        if (data.Count == 0)
        {
            problems.Add("Scene has no data to draw.");
            return false;
        }

        var steps = new List<Step>();
        foreach (var step in raw.Steps.Take(MaxSteps))
        {
            steps.Add(Validate(step, data.Count, problems));
        }

        if (raw.Steps.Count > MaxSteps)
        {
            problems.Add($"Dropped {raw.Steps.Count - MaxSteps} steps beyond the {MaxSteps} step limit.");
        }

        if (steps.Count == 0)
        {
            problems.Add("Scene has no steps to play.");
            return false;
        }

        var sceneType = raw.SceneType;
        if (!KnownSceneTypes.Contains(sceneType))
        {
            problems.Add($"Unknown sceneType '{sceneType}', falling back to '{FallbackSceneType}'.");
            sceneType = FallbackSceneType;
        }

        scene = new Scene
        {
            SceneType = sceneType,
            Title = Truncate(raw.Title, MaxTitleLength),
            Data = data,
            Steps = steps,
        };

        return true;
    }

    private static Step Validate(Step step, int dataCount, List<string> problems)
    {
        // A highlight is decoration, so an out of range one is dropped. A
        // pointer is part of the algorithm's state, so it is clamped instead:
        // losing it entirely would be a bigger lie than moving it one cell.
        var highlight = step.Highlight
            .Where(index =>
            {
                var inRange = index >= 0 && index < dataCount;
                if (!inRange)
                {
                    problems.Add($"Dropped highlight index {index}, outside 0..{dataCount - 1}.");
                }

                return inRange;
            })
            .Distinct()
            .ToList();

        var pointers = step.Pointers
            .Take(MaxPointers)
            .Select(pointer =>
            {
                // -1 and dataCount are both legal: a pointer that has not been
                // placed yet, and one that has walked off the end, are states
                // real two pointer code passes through.
                var index = Math.Clamp(pointer.Index, -1, dataCount);
                if (index != pointer.Index)
                {
                    problems.Add($"Clamped pointer '{pointer.Name}' from {pointer.Index} to {index}.");
                }

                return new Pointer(Truncate(pointer.Name, MaxNameLength), index);
            })
            .ToList();

        var vars = step.Vars
            .Take(MaxVars)
            .Select(v => new Variable(Truncate(v.Name, MaxNameLength), Truncate(v.Value, MaxValueLength)))
            .ToList();

        var (windowStart, windowEnd) = ValidateWindow(step, dataCount, problems);

        return new Step
        {
            Caption = Truncate(step.Caption, MaxCaptionLength),
            Highlight = highlight,
            Pointers = pointers,
            Vars = vars,
            WindowStart = windowStart,
            WindowEnd = windowEnd,
            // A negative line number is meaningless, and 0 already means "none".
            CodeLine = Math.Max(0, step.CodeLine),
        };
    }

    private static (int Start, int End) ValidateWindow(Step step, int dataCount, List<string> problems)
    {
        // Both sentinels means no window, which is the normal case outside
        // slidingWindow scenes. One sentinel is a half specified window, and
        // there is no sensible other bound to invent, so drop it.
        if (step.WindowStart < 0 && step.WindowEnd < 0)
        {
            return (-1, -1);
        }

        if (step.WindowStart < 0 || step.WindowEnd < 0)
        {
            problems.Add(
                $"Dropped half specified window ({step.WindowStart}, {step.WindowEnd}).");
            return (-1, -1);
        }

        var start = Math.Clamp(step.WindowStart, 0, dataCount - 1);
        var end = Math.Clamp(step.WindowEnd, 0, dataCount - 1);

        if (start != step.WindowStart || end != step.WindowEnd)
        {
            problems.Add(
                $"Clamped window ({step.WindowStart}, {step.WindowEnd}) to ({start}, {end}).");
        }

        // An inverted window is an empty window in the source algorithm, but
        // the renderer needs an orderly pair, so normalise it.
        return start <= end ? (start, end) : (end, start);
    }

    private static List<string> Clamp(
        IReadOnlyList<string> values,
        int limit,
        List<string> problems,
        string what,
        Func<string, string> map)
    {
        if (values.Count > limit)
        {
            problems.Add($"Truncated {what} from {values.Count} to {limit} entries.");
        }

        return values.Take(limit).Select(map).ToList();
    }

    private static string Truncate(string? value, int limit)
    {
        if (string.IsNullOrEmpty(value))
        {
            return "";
        }

        return value.Length <= limit ? value : value[..limit];
    }
}
