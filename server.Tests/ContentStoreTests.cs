using System.Text.Json;
using Algoceive.Server.Services;
using Microsoft.Extensions.Logging.Abstractions;

namespace Algoceive.Server.Tests;

public class ContentStoreTests
{
    private static ContentStore Load(string root) =>
        new(root, NullLogger<ContentStore>.Instance);

    /// <summary>
    /// Loads the content actually committed to the repo. This is the test that
    /// catches a typo in a real problem file, which is otherwise only visible
    /// when the server refuses to boot.
    /// </summary>
    [Fact]
    public void RepositoryContentLoads()
    {
        var store = Load(TestContent.RepoContentRoot);

        Assert.NotEmpty(store.Patterns);

        var groups = store.GroupedByPattern();
        Assert.NotEmpty(groups);
        Assert.All(groups, group => Assert.NotEmpty(group.Problems));

        // Two Sum is the problem the Phase 2 verification steps are written
        // against, so its absence should fail loudly.
        Assert.NotNull(store.Find("two-sum"));
    }

    [Fact]
    public void EveryRepositoryTestMatchesItsSignatureArity()
    {
        var store = Load(TestContent.RepoContentRoot);

        foreach (var group in store.GroupedByPattern())
        foreach (var summary in group.Problems)
        {
            var problem = store.Find(summary.Slug)!;
            Assert.All(
                problem.Tests,
                test => Assert.Equal(problem.Solution.Parameters.Count, test.Args.Count));
        }
    }

    [Fact]
    public void FindReturnsNullForUnknownSlug()
    {
        Assert.Null(Load(TestContent.RepoContentRoot).Find("no-such-problem"));
    }

    [Fact]
    public void RejectsSlugThatDoesNotMatchFileName()
    {
        using var content = TestContent.Create();
        content.WriteProblem("actual-file-name", TestContent.ValidProblem() with { Slug = "something-else" });

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains("must match", ex.Message);
    }

    [Fact]
    public void RejectsUnknownPattern()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem() with { Pattern = "not-a-pattern" });

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains("not in patterns.json", ex.Message);
    }

    [Fact]
    public void RejectsInvalidDifficulty()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem() with { Difficulty = "trivial" });

        Assert.Throws<InvalidDataException>(() => Load(content.Root));
    }

    [Fact]
    public void RejectsTestWithWrongNumberOfArguments()
    {
        using var content = TestContent.Create();
        var problem = TestContent.ValidProblem();
        problem.Tests[0].Args.Clear();
        content.WriteProblem("widget", problem);

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains("but the signature declares", ex.Message);
    }

    [Fact]
    public void RejectsProblemWithNoTests()
    {
        using var content = TestContent.Create();
        var problem = TestContent.ValidProblem();
        problem.Tests.Clear();
        content.WriteProblem("widget", problem);

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains("no test cases", ex.Message);
    }

    [Fact]
    public void RejectsMalformedJson()
    {
        using var content = TestContent.Create();
        File.WriteAllText(Path.Combine(content.Root, "problems", "widget.json"), "{ not json");

        Assert.Throws<InvalidDataException>(() => Load(content.Root));
    }

    [Fact]
    public void ThrowsWhenContentDirectoryIsMissing()
    {
        var missing = Path.Combine(Path.GetTempPath(), $"algoceive-missing-{Guid.NewGuid():N}");
        Assert.Throws<DirectoryNotFoundException>(() => Load(missing));
    }

    [Fact]
    public void GroupsFollowPatternOrderAndDropEmptyPatterns()
    {
        using var content = TestContent.Create();
        // patterns.json declares "alpha" at order 1 and "beta" at order 2.
        // Only beta gets a problem, so alpha should not appear at all.
        content.WriteProblem("widget", TestContent.ValidProblem() with { Pattern = "beta" });

        var groups = Load(content.Root).GroupedByPattern();

        var group = Assert.Single(groups);
        Assert.Equal("beta", group.Id);
        Assert.Equal("widget", Assert.Single(group.Problems).Slug);
    }

    // Authored hints. Optional content, so absence is never an error, but a file
    // that exists has to be right — these ship to readers without a model in the
    // loop to paper over a mistake.

    [Fact]
    public void RepositoryHintsAndScenesLoad()
    {
        var store = Load(TestContent.RepoContentRoot);

        // Two Sum is the problem the Phase 2 verification is written against, so
        // it is the one whose hints should always be committed.
        var hints = store.AuthoredHints("two-sum");
        Assert.Equal(["nudge", "approach", "pseudocode", "solution"], hints.Select(h => h.Level));
        Assert.All(hints, hint => Assert.NotEmpty(hint.Text));

        Assert.NotEmpty(store.TopicScenes);
        Assert.All(store.TopicScenes.Values, scene => Assert.NotEmpty(scene.Steps));
    }

    [Fact]
    public void AuthoredHintsAreEmptyForAProblemWithNoHintsFile()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem());

        // The whole point: an unauthored problem falls through to the live path
        // rather than failing, so hints can be written a few at a time.
        Assert.Empty(Load(content.Root).AuthoredHints("widget"));
    }

    [Fact]
    public void RejectsHintsWhoseSlugDoesNotMatchTheFileName()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem());
        content.WriteHints("widget", new
        {
            slug = "something-else",
            hints = new[] { new { level = "nudge", text = "hi", scene = TestContent.ValidScene() } },
        });

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains("must match", ex.Message);
    }

    [Fact]
    public void RejectsHintsForAProblemThatDoesNotExist()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem());
        content.WriteHints("ghost", new
        {
            slug = "ghost",
            hints = new[] { new { level = "nudge", text = "hi", scene = TestContent.ValidScene() } },
        });

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains("no matching problem", ex.Message);
    }

    [Theory]
    [InlineData("hint", "Expected one of")]
    [InlineData("", "Expected one of")]
    public void RejectsAnUnknownHintLevel(string level, string expected)
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem());
        content.WriteHints("widget", new
        {
            slug = "widget",
            hints = new[] { new { level, text = "hi", scene = TestContent.ValidScene() } },
        });

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains(expected, ex.Message);
    }

    [Fact]
    public void RejectsTwoHintsAtTheSameLevel()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem());
        content.WriteHints("widget", new
        {
            slug = "widget",
            hints = new[]
            {
                new { level = "nudge", text = "one", scene = TestContent.ValidScene() },
                new { level = "nudge", text = "two", scene = TestContent.ValidScene() },
            },
        });

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains("two 'nudge' entries", ex.Message);
    }

    [Fact]
    public void RejectsAHintWithNoText()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem());
        content.WriteHints("widget", new
        {
            slug = "widget",
            hints = new[] { new { level = "nudge", text = "   ", scene = TestContent.ValidScene() } },
        });

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains("no text", ex.Message);
    }

    [Fact]
    public void RejectsAHintWhoseSceneHasNothingToDraw()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem());
        content.WriteHints("widget", new
        {
            slug = "widget",
            hints = new[]
            {
                new
                {
                    level = "nudge",
                    text = "hi",
                    scene = new { sceneType = "array", title = "t", data = Array.Empty<string>(), steps = Array.Empty<object>() },
                },
            },
        });

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains("unusable scene", ex.Message);
    }

    [Fact]
    public void AHintWithNoSceneIsAllowed()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem());
        content.WriteHints("widget", new
        {
            slug = "widget",
            hints = new[] { new { level = "nudge", text = "prose only" } },
        });

        var hint = Assert.Single(Load(content.Root).AuthoredHints("widget"));
        Assert.Null(hint.Scene);
    }

    [Fact]
    public void HintsAreOrderedByUnlockOrderNotFileOrder()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem());
        content.WriteHints("widget", new
        {
            slug = "widget",
            hints = new[]
            {
                new { level = "solution", text = "d" },
                new { level = "nudge", text = "a" },
                new { level = "pseudocode", text = "c" },
            },
        });

        Assert.Equal(
            ["nudge", "pseudocode", "solution"],
            Load(content.Root).AuthoredHints("widget").Select(h => h.Level));
    }

    [Fact]
    public void RejectsAMalformedTopicScene()
    {
        using var content = TestContent.Create();
        content.WriteProblem("widget", TestContent.ValidProblem());
        content.WriteScene("broken", "{ not json");

        var ex = Assert.Throws<InvalidDataException>(() => Load(content.Root));
        Assert.Contains("not valid JSON", ex.Message);
    }

    [Fact]
    public void ProblemsWithinAPatternAreOrderedByLeetcodeId()
    {
        using var content = TestContent.Create();
        content.WriteProblem("later", TestContent.ValidProblem() with { Slug = "later", LeetcodeId = 200 });
        content.WriteProblem("earlier", TestContent.ValidProblem() with { Slug = "earlier", LeetcodeId = 7 });

        var group = Assert.Single(Load(content.Root).GroupedByPattern());

        Assert.Equal(["earlier", "later"], group.Problems.Select(p => p.Slug));
    }
}

/// <summary>Builds throwaway content directories for the validation tests.</summary>
internal sealed class TestContent : IDisposable
{
    private static readonly JsonSerializerOptions WriteOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true,
    };

    public string Root { get; }

    private TestContent(string root) => Root = root;

    public static TestContent Create()
    {
        var root = Path.Combine(Path.GetTempPath(), $"algoceive-content-{Guid.NewGuid():N}");
        Directory.CreateDirectory(Path.Combine(root, "problems"));

        File.WriteAllText(
            Path.Combine(root, "patterns.json"),
            """
            [
              { "id": "alpha", "title": "Alpha", "blurb": "first", "order": 1 },
              { "id": "beta",  "title": "Beta",  "blurb": "second", "order": 2 }
            ]
            """);

        return new TestContent(root);
    }

    public void WriteProblem(string fileName, ProblemFixture problem) =>
        File.WriteAllText(
            Path.Combine(Root, "problems", $"{fileName}.json"),
            JsonSerializer.Serialize(problem, WriteOptions));

    public void WriteHints(string fileName, object hints)
    {
        Directory.CreateDirectory(Path.Combine(Root, "hints"));
        File.WriteAllText(
            Path.Combine(Root, "hints", $"{fileName}.json"),
            JsonSerializer.Serialize(hints, WriteOptions));
    }

    public void WriteScene(string fileName, string json)
    {
        Directory.CreateDirectory(Path.Combine(Root, "scenes"));
        File.WriteAllText(Path.Combine(Root, "scenes", $"{fileName}.json"), json);
    }

    public static ProblemFixture ValidProblem() => new();

    /// <summary>A scene with the minimum the validator will accept.</summary>
    public static object ValidScene() => new
    {
        sceneType = "array",
        title = "A scene",
        data = new[] { "1", "2" },
        steps = new[]
        {
            new
            {
                caption = "a frame",
                highlight = Array.Empty<int>(),
                pointers = Array.Empty<object>(),
                vars = Array.Empty<object>(),
                windowStart = -1,
                windowEnd = -1,
                codeLine = 0,
            },
        },
    };

    public void Dispose()
    {
        try
        {
            Directory.Delete(Root, recursive: true);
        }
        catch (IOException)
        {
            // A leaked temp directory is not worth failing a test over.
        }
    }

    /// <summary>Finds the repo's content directory from the test assembly location.</summary>
    public static string RepoContentRoot { get; } = FindRepoContent();

    private static string FindRepoContent()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        for (var depth = 0; dir is not null && depth < 8; depth++, dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, "content");
            if (File.Exists(Path.Combine(candidate, "patterns.json")))
            {
                return candidate;
            }
        }

        throw new DirectoryNotFoundException(
            $"Could not find the repo content directory above '{AppContext.BaseDirectory}'.");
    }
}

/// <summary>
/// A mutable mirror of the problem file shape, so tests can build a valid
/// problem and then break exactly one thing about it.
/// </summary>
internal record ProblemFixture
{
    public string Slug { get; init; } = "widget";
    public string Title { get; init; } = "Widget";
    public string Difficulty { get; init; } = "easy";
    public string Pattern { get; init; } = "beta";
    public int? LeetcodeId { get; init; } = 1;
    public string Statement { get; init; } = "Do the thing.";
    public List<object> Examples { get; init; } = [new { input = "x = 1", output = "1" }];
    public List<string> Constraints { get; init; } = ["1 <= x <= 10"];

    public object Solution { get; init; } = new
    {
        method = "Widget",
        returnType = "int",
        parameters = new[] { new { name = "x", type = "int" } },
    };

    public List<string> SupportTypes { get; init; } = [];
    public string StarterCode { get; init; } = "public class Solution { }";
    public List<TestFixture> Tests { get; init; } = [new()];
    public string Compare { get; init; } = "exact";
    public object TraceMapping { get; init; } = new { sceneType = "array", collection = "x" };
}

internal record TestFixture
{
    public string Name { get; init; } = "example";
    public List<int> Args { get; init; } = [1];
    public int Expected { get; init; } = 1;
}
