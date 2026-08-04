using System.Text.Json;
using System.Text.Json.Nodes;
using Algoceive.Server.Models;
using Algoceive.Server.Services;

namespace Algoceive.Server.Tests;

/// <summary>
/// The validator's contract is narrower than it looks: the tool schema is
/// strict, so types and required fields are guaranteed by construction. What is
/// not guaranteed is ranges, because the API does not enforce numeric or length
/// constraints. So these tests are almost entirely about clamping, and about
/// the one rule that decides whether a hint keeps its animation at all: reject
/// only when there would be nothing to draw.
/// </summary>
public class SceneValidatorTests
{
    [Fact]
    public void KeepsAValidSceneIntact()
    {
        var (ok, scene, notes) = Validate(SceneJson(
            sceneType: "array",
            title: "Two pointers converging",
            data: ["2", "7", "11", "15"],
            steps: [
                StepJson(
                    caption: "sum = 17 > 9, move R left",
                    highlight: [0, 3],
                    pointers: [PointerJson("L", 0), PointerJson("R", 3)],
                    vars: [VarJson("sum", "17")],
                    codeLine: 7),
            ]));

        Assert.True(ok);
        Assert.Empty(notes);
        Assert.Equal("array", scene.SceneType);
        Assert.Equal("Two pointers converging", scene.Title);
        Assert.Equal(["2", "7", "11", "15"], scene.Data);

        var step = Assert.Single(scene.Steps);
        Assert.Equal("sum = 17 > 9, move R left", step.Caption);
        Assert.Equal([0, 3], step.Highlight);
        Assert.Equal([new Pointer("L", 0), new Pointer("R", 3)], step.Pointers);
        Assert.Equal([new Variable("sum", "17")], step.Vars);
        Assert.Equal(7, step.CodeLine);
        Assert.Equal(-1, step.WindowStart);
        Assert.Equal(-1, step.WindowEnd);
    }

    [Fact]
    public void AcceptsToolInputAsADictionary()
    {
        // The overload the streaming path would use if it handed over the SDK's
        // parsed input rather than the raw JSON text.
        var input = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(
            """
            {
              "sceneType": "slidingWindow",
              "title": "Growing the window",
              "data": ["a", "b", "c"],
              "steps": [
                { "caption": "start", "highlight": [], "pointers": [], "vars": [],
                  "windowStart": 0, "windowEnd": 1, "codeLine": 0 }
              ]
            }
            """)!;

        Assert.True(SceneValidator.TryValidate(input, out var scene, out var notes));
        Assert.Empty(notes);
        Assert.Equal("slidingWindow", scene.SceneType);
        Assert.Equal((0, 1), (scene.Steps[0].WindowStart, scene.Steps[0].WindowEnd));
    }

    // Rejection. Only three things earn it, and all three mean an empty frame.

    [Fact]
    public void RejectsASceneWithNoDataAndNoCellsAnywhere()
    {
        var (ok, _, notes) = Validate(SceneJson(data: [], steps: [StepJson()]));

        Assert.False(ok);
        Assert.Contains(notes, note => note.Contains("no data"));
    }

    [Fact]
    public void AcceptsEmptyDataWhenTheFramesSupplyTheContents()
    {
        // A stack starts empty and fills as it goes, so all of its content is
        // in the steps. Rejecting this was a real bug: every stack scene the
        // model produced was discarded for having "no data to draw".
        var (ok, scene, notes) = Validate(SceneJson(
            sceneType: "stack",
            data: [],
            steps: [StepJson(cells: []), StepJson(cells: ["("]), StepJson(cells: ["(", "["])]));

        Assert.True(ok);
        Assert.Empty(scene.Data);
        Assert.Equal(3, scene.Steps.Count);
        Assert.Equal(["(", "["], scene.Steps[2].Cells);
        Assert.Empty(notes);
    }

    [Fact]
    public void RejectsASceneWithNoSteps()
    {
        var (ok, _, notes) = Validate(SceneJson(steps: []));

        Assert.False(ok);
        Assert.Contains(notes, note => note.Contains("no steps"));
    }

    [Fact]
    public void RejectsInputMissingARequiredField()
    {
        // Strict mode should make this unreachable, but the validator is also
        // the boundary for the Phase 4 tracer, which has no schema behind it.
        var input = JsonNode.Parse("""{ "title": "no sceneType", "data": ["1"], "steps": [] }""");

        Assert.False(SceneValidator.TryValidate(input, out _, out var notes));
        Assert.NotEmpty(notes);
    }

    [Fact]
    public void RejectsNullInput()
    {
        Assert.False(SceneValidator.TryValidate((JsonNode?)null, out _, out var notes));
        Assert.Contains(notes, note => note.Contains("null"));
    }

    [Fact]
    public void RejectsInputOfTheWrongShape()
    {
        var input = JsonNode.Parse("""{ "sceneType": "array", "title": "t", "data": "not an array", "steps": [] }""");

        Assert.False(SceneValidator.TryValidate(input, out _, out var notes));
        Assert.NotEmpty(notes);
    }

    // Size limits. Sized for legibility, so exceeding one costs the excess and
    // never the whole scene.

    [Fact]
    public void TruncatesDataBeyondTheLimit()
    {
        var data = Enumerable.Range(0, SceneValidator.MaxData + 10).Select(i => i.ToString()).ToArray();

        var (ok, scene, notes) = Validate(SceneJson(data: data, steps: [StepJson()]));

        Assert.True(ok);
        Assert.Equal(SceneValidator.MaxData, scene.Data.Count);
        Assert.Contains(notes, note => note.Contains("Truncated data"));
    }

    [Fact]
    public void DropsStepsBeyondTheLimit()
    {
        var steps = Enumerable.Range(0, SceneValidator.MaxSteps + 5).Select(_ => StepJson()).ToArray();

        var (ok, scene, notes) = Validate(SceneJson(steps: steps));

        Assert.True(ok);
        Assert.Equal(SceneValidator.MaxSteps, scene.Steps.Count);
        Assert.Contains(notes, note => note.Contains("Dropped 5 steps"));
    }

    [Fact]
    public void DropsPointersBeyondTheLimit()
    {
        var pointers = Enumerable.Range(0, SceneValidator.MaxPointers + 3)
            .Select(i => PointerJson($"p{i}", 0))
            .ToArray();

        var (ok, scene, _) = Validate(SceneJson(steps: [StepJson(pointers: pointers)]));

        Assert.True(ok);
        Assert.Equal(SceneValidator.MaxPointers, scene.Steps[0].Pointers.Count);
    }

    [Fact]
    public void DropsVarsBeyondTheLimit()
    {
        var vars = Enumerable.Range(0, SceneValidator.MaxVars + 3)
            .Select(i => VarJson($"v{i}", "0"))
            .ToArray();

        var (ok, scene, _) = Validate(SceneJson(steps: [StepJson(vars: vars)]));

        Assert.True(ok);
        Assert.Equal(SceneValidator.MaxVars, scene.Steps[0].Vars.Count);
    }

    [Fact]
    public void TruncatesLongText()
    {
        var (ok, scene, _) = Validate(SceneJson(
            title: new string('t', 500),
            data: [new string('d', 100)],
            steps: [
                StepJson(
                    caption: new string('c', 500),
                    pointers: [PointerJson(new string('n', 100), 0)],
                    vars: [VarJson(new string('n', 100), new string('v', 100))]),
            ]));

        Assert.True(ok);
        Assert.Equal(120, scene.Title.Length);
        Assert.Equal(12, scene.Data[0].Length);

        var step = scene.Steps[0];
        Assert.Equal(240, step.Caption.Length);
        Assert.Equal(24, step.Pointers[0].Name.Length);
        Assert.Equal(24, step.Vars[0].Name.Length);
        Assert.Equal(48, step.Vars[0].Value.Length);
    }

    // sceneType.

    [Fact]
    public void FallsBackToArrayForAnUnknownSceneType()
    {
        // The renderer catalogue grows faster in the prompt than in the client,
        // so a sceneType with no renderer is a real and recoverable outcome.
        // This used to be "graph", which stopped being a good example of an
        // unknown type the moment GraphScene landed.
        var (ok, scene, notes) = Validate(SceneJson(sceneType: "hypercube", steps: [StepJson()]));

        Assert.True(ok);
        Assert.Equal("array", scene.SceneType);
        Assert.Contains(notes, note => note.Contains("Unknown sceneType 'hypercube'"));
    }

    // Highlights are decoration, so a bad one is dropped.

    [Fact]
    public void DropsOutOfRangeHighlights()
    {
        var (ok, scene, notes) = Validate(SceneJson(
            data: ["a", "b", "c"],
            steps: [StepJson(highlight: [-1, 0, 2, 3, 99])]));

        Assert.True(ok);
        Assert.Equal([0, 2], scene.Steps[0].Highlight);
        Assert.Contains(notes, note => note.Contains("Dropped highlight index 99"));
    }

    [Fact]
    public void DeduplicatesHighlights()
    {
        var (ok, scene, _) = Validate(SceneJson(
            data: ["a", "b", "c"],
            steps: [StepJson(highlight: [1, 1, 1])]));

        Assert.True(ok);
        Assert.Equal([1], scene.Steps[0].Highlight);
    }

    // Pointers are algorithm state, so a bad one is clamped rather than lost.

    [Theory]
    [InlineData(-5, -1)]
    [InlineData(99, 3)]
    public void ClampsPointersIntoRange(int given, int expected)
    {
        var (ok, scene, notes) = Validate(SceneJson(
            data: ["a", "b", "c"],
            steps: [StepJson(pointers: [PointerJson("i", given)])]));

        Assert.True(ok);
        Assert.Equal(expected, scene.Steps[0].Pointers[0].Index);
        Assert.Contains(notes, note => note.Contains($"Clamped pointer 'i' from {given}"));
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(0)]
    [InlineData(2)]
    [InlineData(3)]
    public void KeepsLegalPointerPositionsIncludingBothSentinels(int index)
    {
        // -1 is not yet placed and data.Count is walked off the end. Both are
        // states real two pointer code passes through, so neither is an error.
        var (ok, scene, notes) = Validate(SceneJson(
            data: ["a", "b", "c"],
            steps: [StepJson(pointers: [PointerJson("i", index)])]));

        Assert.True(ok);
        Assert.Equal(index, scene.Steps[0].Pointers[0].Index);
        Assert.Empty(notes);
    }

    // Windows.

    [Fact]
    public void TreatsBothSentinelsAsNoWindow()
    {
        var (ok, scene, notes) = Validate(SceneJson(steps: [StepJson(windowStart: -1, windowEnd: -1)]));

        Assert.True(ok);
        Assert.Equal((-1, -1), (scene.Steps[0].WindowStart, scene.Steps[0].WindowEnd));
        Assert.Empty(notes);
    }

    [Theory]
    [InlineData(0, -1)]
    [InlineData(-1, 2)]
    public void DropsAHalfSpecifiedWindow(int start, int end)
    {
        // There is no defensible bound to invent for the missing half, and a
        // window guessed wrong is worse than no shading at all.
        var (ok, scene, notes) = Validate(SceneJson(
            data: ["a", "b", "c"],
            steps: [StepJson(windowStart: start, windowEnd: end)]));

        Assert.True(ok);
        Assert.Equal((-1, -1), (scene.Steps[0].WindowStart, scene.Steps[0].WindowEnd));
        Assert.Contains(notes, note => note.Contains("half specified window"));
    }

    [Fact]
    public void ClampsAWindowIntoRange()
    {
        var (ok, scene, notes) = Validate(SceneJson(
            data: ["a", "b", "c"],
            steps: [StepJson(windowStart: 1, windowEnd: 99)]));

        Assert.True(ok);
        Assert.Equal((1, 2), (scene.Steps[0].WindowStart, scene.Steps[0].WindowEnd));
        Assert.Contains(notes, note => note.Contains("Clamped window"));
    }

    [Fact]
    public void NormalisesAnInvertedWindow()
    {
        // An inverted window means an empty window in the source algorithm, but
        // the renderer needs an orderly pair to shade.
        var (ok, scene, _) = Validate(SceneJson(
            data: ["a", "b", "c", "d"],
            steps: [StepJson(windowStart: 3, windowEnd: 1)]));

        Assert.True(ok);
        Assert.Equal((1, 3), (scene.Steps[0].WindowStart, scene.Steps[0].WindowEnd));
    }

    // codeLine.

    [Fact]
    public void FloorsNegativeCodeLinesToZero()
    {
        var (ok, scene, _) = Validate(SceneJson(steps: [StepJson(codeLine: -4)]));

        Assert.True(ok);
        Assert.Equal(0, scene.Steps[0].CodeLine);
    }

    [Fact]
    public void LeavesLargeCodeLinesAlone()
    {
        // The validator cannot see the code block, so it has no basis for an
        // upper bound. The hint renderer ignores a line it does not have.
        var (ok, scene, _) = Validate(SceneJson(steps: [StepJson(codeLine: 400)]));

        Assert.True(ok);
        Assert.Equal(400, scene.Steps[0].CodeLine);
    }

    // A whole-scene case, because the individual rules above each look at one
    // field and the real failure mode is several at once.

    [Fact]
    public void SalvagesASceneThatIsWrongInEveryWayAtOnce()
    {
        var (ok, scene, notes) = Validate(SceneJson(
            sceneType: "tesseract",
            data: ["a", "b", "c"],
            steps: [
                StepJson(
                    highlight: [99],
                    pointers: [PointerJson("L", -9)],
                    windowStart: 7,
                    windowEnd: 4,
                    codeLine: -1),
            ]));

        Assert.True(ok);
        Assert.Equal("array", scene.SceneType);

        var step = scene.Steps[0];
        Assert.Empty(step.Highlight);
        Assert.Equal(-1, step.Pointers[0].Index);
        Assert.Equal((2, 2), (step.WindowStart, step.WindowEnd));
        Assert.Equal(0, step.CodeLine);
        Assert.True(notes.Count >= 4, $"Expected a note per repair, got: {string.Join("; ", notes)}");
    }

    // The six renderers added after the first two. Edges and columns are
    // structure, so they are policed harder than the decorative fields: a scene
    // that cannot be laid out is worse than one that is laid out plainly.

    [Theory]
    [InlineData("stack")]
    [InlineData("linkedList")]
    [InlineData("tree")]
    [InlineData("graph")]
    [InlineData("grid")]
    [InlineData("dpTable")]
    public void AcceptsEveryRendererTheClientHas(string sceneType)
    {
        var (ok, scene, _) = Validate(SceneJson(sceneType: sceneType, steps: [StepJson()]));

        Assert.True(ok);
        Assert.Equal(sceneType, scene.SceneType);
    }

    [Fact]
    public void KeepsEdgesOnALinkedSceneType()
    {
        var (ok, scene, notes) = Validate(SceneJson(
            sceneType: "tree",
            data: ["a", "b", "c"],
            edges: [EdgeJson(0, 1), EdgeJson(0, 2, "left")],
            steps: [StepJson()]));

        Assert.True(ok);
        Assert.Empty(notes);
        Assert.Equal([new Edge(0, 1, ""), new Edge(0, 2, "left")], scene.Edges);
    }

    [Fact]
    public void DropsEdgesOnASceneTypeThatCannotDrawThem()
    {
        // Otherwise a mislabelled scene smuggles in a structure the renderer
        // has no way to show, and the reader is told about a relationship the
        // picture never draws.
        var (ok, scene, notes) = Validate(SceneJson(
            sceneType: "array",
            edges: [EdgeJson(0, 1)],
            steps: [StepJson()]));

        Assert.True(ok);
        Assert.Empty(scene.Edges);
        Assert.Contains(notes, note => note.Contains("do not draw them"));
    }

    [Fact]
    public void DropsAnEdgePointingAtANodeThatDoesNotExist()
    {
        var (ok, scene, notes) = Validate(SceneJson(
            sceneType: "graph",
            data: ["a", "b"],
            edges: [EdgeJson(0, 1), EdgeJson(0, 9)],
            steps: [StepJson()]));

        Assert.True(ok);
        Assert.Single(scene.Edges);
        Assert.Contains(notes, note => note.Contains("Dropped edge 0->9"));
    }

    [Fact]
    public void DropsSelfEdgesAndDuplicates()
    {
        var (ok, scene, notes) = Validate(SceneJson(
            sceneType: "graph",
            data: ["a", "b"],
            edges: [EdgeJson(0, 0), EdgeJson(0, 1), EdgeJson(0, 1)],
            steps: [StepJson()]));

        Assert.True(ok);
        Assert.Equal([new Edge(0, 1, "")], scene.Edges);
        Assert.Contains(notes, note => note.Contains("self edge"));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-2)]
    [InlineData(99)]
    public void ClampsAnUnusableColumnCountToASingleRow(int columns)
    {
        var (ok, scene, notes) = Validate(SceneJson(
            sceneType: "grid",
            data: ["a", "b", "c", "d"],
            columns: columns,
            steps: [StepJson()]));

        Assert.True(ok);
        Assert.Equal(4, scene.Columns);
        Assert.Contains(notes, note => note.Contains("Clamped columns"));
    }

    [Fact]
    public void LeavesColumnsAtZeroForANonGridSceneType()
    {
        var (ok, scene, _) = Validate(SceneJson(sceneType: "stack", columns: 3, steps: [StepJson()]));

        Assert.True(ok);
        Assert.Equal(0, scene.Columns);
    }

    [Fact]
    public void ValidatesIndicesAgainstTheFramesOwnCells()
    {
        // The stack case. On a frame that has pushed twice there are two cells
        // to point at, whatever the scene declared, and validating against the
        // scene's data would clamp a perfectly good pointer.
        var (ok, scene, notes) = Validate(SceneJson(
            sceneType: "stack",
            data: ["a"],
            steps: [
                StepJson(
                    cells: ["a", "b", "c"],
                    highlight: [2],
                    pointers: [PointerJson("top", 2)]),
            ]));

        Assert.True(ok);
        Assert.Empty(notes);
        Assert.Equal(["a", "b", "c"], scene.Steps[0].Cells);
        Assert.Equal([2], scene.Steps[0].Highlight);
        Assert.Equal(2, scene.Steps[0].Pointers[0].Index);
    }

    [Fact]
    public void FallsBackToSceneDataWhenAFrameStatesNoCells()
    {
        var (ok, scene, notes) = Validate(SceneJson(
            data: ["a", "b", "c"],
            steps: [StepJson(highlight: [2])]));

        Assert.True(ok);
        Assert.Empty(scene.Steps[0].Cells);
        Assert.Equal([2], scene.Steps[0].Highlight);
        Assert.Empty(notes);
    }

    [Fact]
    public void ClampsAgainstAShorterFrameAfterAPop()
    {
        var (ok, scene, notes) = Validate(SceneJson(
            sceneType: "stack",
            data: ["a", "b", "c", "d"],
            steps: [StepJson(cells: ["a"], highlight: [3], pointers: [PointerJson("top", 3)])]));

        Assert.True(ok);
        Assert.Empty(scene.Steps[0].Highlight);
        Assert.Equal(1, scene.Steps[0].Pointers[0].Index);
        Assert.Contains(notes, note => note.Contains("Dropped highlight index 3"));
    }

    // Fixtures. Anonymous objects rather than the Scene record, so a test can
    // build input the record itself could not hold.

    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    private static (bool Ok, Scene Scene, IReadOnlyList<string> Notes) Validate(JsonNode input)
    {
        var ok = SceneValidator.TryValidate(input, out var scene, out var notes);
        return (ok, scene, notes);
    }

    private static JsonNode SceneJson(
        string sceneType = "array",
        string title = "A scene",
        string[]? data = null,
        object[]? edges = null,
        int columns = 0,
        object[]? steps = null) =>
        JsonSerializer.SerializeToNode(
            new
            {
                sceneType,
                title,
                data = data ?? ["a", "b", "c", "d"],
                edges = edges ?? [],
                columns,
                steps = steps ?? [StepJson()],
            },
            Web)!;

    private static object StepJson(
        string caption = "a frame",
        string[]? cells = null,
        int[]? highlight = null,
        object[]? pointers = null,
        object[]? vars = null,
        int windowStart = -1,
        int windowEnd = -1,
        int codeLine = 0) =>
        new
        {
            caption,
            cells = cells ?? [],
            highlight = highlight ?? [],
            pointers = pointers ?? [],
            vars = vars ?? [],
            windowStart,
            windowEnd,
            codeLine,
        };

    private static object EdgeJson(int from, int to, string label = "") => new { from, to, label };

    private static object PointerJson(string name, int index) => new { name, index };

    private static object VarJson(string name, string value) => new { name, value };
}
