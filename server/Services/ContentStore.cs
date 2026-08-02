using System.Collections.Frozen;
using System.Text.Json;
using System.Text.Json.Nodes;
using Algoceive.Server.Models;

namespace Algoceive.Server.Services;

/// <summary>
/// Loads content/problems and content/patterns.json once at startup and holds
/// them in memory. The content set is small and read only at runtime, so there
/// is no reason to touch disk per request.
///
/// Validation happens here rather than at request time. A malformed problem
/// file should fail the build of the app, loudly, not surface as a broken page.
/// </summary>
public sealed class ContentStore
{
    private static readonly JsonSerializerOptions ReadOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true,
    };

    private static readonly string[] ValidDifficulties = ["easy", "medium", "hard"];
    private static readonly string[] ValidCompares = ["exact", "unordered", "set"];

    /// <summary>Mirrors the unlock order in Hints.cs, which the client also gates on.</summary>
    private static readonly string[] ValidLevels = ["nudge", "approach", "pseudocode", "solution"];

    private readonly FrozenDictionary<string, Problem> _problems;
    private readonly FrozenDictionary<string, IReadOnlyList<AuthoredHint>> _authoredHints;
    private readonly FrozenDictionary<string, Scene> _topicScenes;
    private readonly IReadOnlyList<PatternMeta> _patterns;

    public ContentStore(string contentRoot, ILogger<ContentStore> logger)
    {
        if (!Directory.Exists(contentRoot))
        {
            throw new DirectoryNotFoundException(
                $"Content directory not found at '{contentRoot}'. Set Content:Path if it lives elsewhere.");
        }

        _patterns = LoadPatterns(contentRoot);
        _problems = LoadProblems(contentRoot, _patterns);
        _authoredHints = LoadAuthoredHints(contentRoot, _problems, logger);
        _topicScenes = LoadTopicScenes(contentRoot, logger);

        logger.LogInformation(
            "Loaded {ProblemCount} problems across {PatternCount} patterns from {Root}. "
            + "{HintCount} of them have authored hints.",
            _problems.Count, _patterns.Count, contentRoot, _authoredHints.Count);
    }

    private static IReadOnlyList<PatternMeta> LoadPatterns(string contentRoot)
    {
        var path = Path.Combine(contentRoot, "patterns.json");
        if (!File.Exists(path))
        {
            throw new FileNotFoundException($"patterns.json not found at '{path}'.");
        }

        var patterns = JsonSerializer.Deserialize<List<PatternMeta>>(File.ReadAllText(path), ReadOptions)
            ?? throw new InvalidDataException("patterns.json deserialized to null.");

        var duplicate = patterns.GroupBy(p => p.Id).FirstOrDefault(g => g.Count() > 1);
        if (duplicate is not null)
        {
            throw new InvalidDataException($"patterns.json has a duplicate id '{duplicate.Key}'.");
        }

        return [.. patterns.OrderBy(p => p.Order)];
    }

    private static FrozenDictionary<string, Problem> LoadProblems(
        string contentRoot,
        IReadOnlyList<PatternMeta> patterns)
    {
        var dir = Path.Combine(contentRoot, "problems");
        if (!Directory.Exists(dir))
        {
            throw new DirectoryNotFoundException($"Problems directory not found at '{dir}'.");
        }

        var patternIds = patterns.Select(p => p.Id).ToHashSet(StringComparer.Ordinal);
        var problems = new Dictionary<string, Problem>(StringComparer.Ordinal);

        foreach (var path in Directory.EnumerateFiles(dir, "*.json").OrderBy(p => p, StringComparer.Ordinal))
        {
            var fileName = Path.GetFileNameWithoutExtension(path);

            Problem problem;
            try
            {
                problem = JsonSerializer.Deserialize<Problem>(File.ReadAllText(path), ReadOptions)
                    ?? throw new InvalidDataException("deserialized to null");
            }
            catch (Exception ex) when (ex is JsonException or InvalidDataException)
            {
                throw new InvalidDataException($"Problem '{fileName}' could not be read: {ex.Message}", ex);
            }

            Validate(problem, fileName, patternIds);
            problems.Add(problem.Slug, problem);
        }

        if (problems.Count == 0)
        {
            throw new InvalidDataException($"No problem files found in '{dir}'.");
        }

        return problems.ToFrozenDictionary(StringComparer.Ordinal);
    }

    /// <summary>
    /// Loads content/hints, which is optional in a way the other content is not.
    /// A problem with no hints file simply falls through to the Claude path, so
    /// the two can be authored one at a time rather than all at once.
    /// </summary>
    private static FrozenDictionary<string, IReadOnlyList<AuthoredHint>> LoadAuthoredHints(
        string contentRoot,
        FrozenDictionary<string, Problem> problems,
        ILogger logger)
    {
        var dir = Path.Combine(contentRoot, "hints");
        if (!Directory.Exists(dir))
        {
            return FrozenDictionary<string, IReadOnlyList<AuthoredHint>>.Empty;
        }

        var sets = new Dictionary<string, IReadOnlyList<AuthoredHint>>(StringComparer.Ordinal);

        foreach (var path in Directory.EnumerateFiles(dir, "*.json").OrderBy(p => p, StringComparer.Ordinal))
        {
            var fileName = Path.GetFileNameWithoutExtension(path);

            AuthoredHintFile file;
            try
            {
                file = JsonSerializer.Deserialize<AuthoredHintFile>(File.ReadAllText(path), ReadOptions)
                    ?? throw new InvalidDataException("deserialized to null");
            }
            catch (Exception ex) when (ex is JsonException or InvalidDataException)
            {
                throw new InvalidDataException($"Hints '{fileName}' could not be read: {ex.Message}", ex);
            }

            if (!string.Equals(file.Slug, fileName, StringComparison.Ordinal))
            {
                throw new InvalidDataException(
                    $"Hints '{fileName}.json' declares slug '{file.Slug}'. They must match.");
            }

            // Hints for a problem that does not exist are dead content, and the
            // usual cause is a problem being renamed without its hints.
            if (!problems.ContainsKey(file.Slug))
            {
                throw new InvalidDataException(
                    $"Hints '{fileName}' has no matching problem in content/problems.");
            }

            sets.Add(file.Slug, ValidateHints(file, fileName, logger));
        }

        return sets.ToFrozenDictionary(StringComparer.Ordinal);
    }

    /// <summary>
    /// Loads content/scenes purely to validate it.
    /// </summary>
    /// <remarks>
    /// The client imports these files directly through the bundler, the same way
    /// it imports topics, so nothing here is ever served. What this buys is the
    /// check: a scene with a pointer off the end of its data fails startup and
    /// `dotnet test` rather than reaching a reader as a broken figure. The Learn
    /// section keeps working without the server; only the safety net needs it.
    /// </remarks>
    private static FrozenDictionary<string, Scene> LoadTopicScenes(string contentRoot, ILogger logger)
    {
        var dir = Path.Combine(contentRoot, "scenes");
        if (!Directory.Exists(dir))
        {
            return FrozenDictionary<string, Scene>.Empty;
        }

        var scenes = new Dictionary<string, Scene>(StringComparer.Ordinal);

        foreach (var path in Directory.EnumerateFiles(dir, "*.json").OrderBy(p => p, StringComparer.Ordinal))
        {
            var name = Path.GetFileNameWithoutExtension(path);

            JsonNode? node;
            try
            {
                node = JsonNode.Parse(File.ReadAllText(path));
            }
            catch (JsonException ex)
            {
                throw new InvalidDataException($"Scene '{name}' is not valid JSON: {ex.Message}", ex);
            }

            var scene = ValidateScene(node, $"scenes/{name}", name, logger)
                ?? throw new InvalidDataException($"Scene '{name}' is empty.");

            scenes.Add(name, scene);
        }

        return scenes.ToFrozenDictionary(StringComparer.Ordinal);
    }

    private static IReadOnlyList<AuthoredHint> ValidateHints(
        AuthoredHintFile file,
        string fileName,
        ILogger logger)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var hints = new List<AuthoredHint>();

        foreach (var entry in file.Hints)
        {
            if (!ValidLevels.Contains(entry.Level, StringComparer.Ordinal))
            {
                throw new InvalidDataException(
                    $"Hints '{fileName}' has level '{entry.Level}'. Expected one of {string.Join(", ", ValidLevels)}.");
            }

            // Two hints at one level would make "which one did I earn" ambiguous
            // for the unlock ladder, which keys on level alone.
            if (!seen.Add(entry.Level))
            {
                throw new InvalidDataException($"Hints '{fileName}' has two '{entry.Level}' entries.");
            }

            if (string.IsNullOrWhiteSpace(entry.Text))
            {
                throw new InvalidDataException($"Hints '{fileName}' level '{entry.Level}' has no text.");
            }

            hints.Add(new AuthoredHint
            {
                Level = entry.Level,
                Text = entry.Text,
                Scene = ValidateScene(entry.Scene, fileName, entry.Level, logger),
            });
        }

        // Level order is the unlock order, not file order, so a file that lists
        // them out of sequence still behaves.
        return [.. hints.OrderBy(h => Array.IndexOf(ValidLevels, h.Level))];
    }

    /// <summary>
    /// Runs an authored scene through the same validator the Claude path uses.
    /// A scene that clamps is kept and logged: the authored case is the one where
    /// somebody can actually go and fix the file, so the note is worth printing.
    /// </summary>
    private static Scene? ValidateScene(JsonNode? node, string fileName, string level, ILogger logger)
    {
        if (node is null)
        {
            return null;
        }

        if (!SceneValidator.TryValidate(node, out var scene, out var notes))
        {
            throw new InvalidDataException(
                $"Hints '{fileName}' level '{level}' has an unusable scene: {string.Join("; ", notes)}");
        }

        if (notes.Count > 0)
        {
            logger.LogWarning(
                "Hints {File} level {Level}: scene was clamped: {Notes}",
                fileName, level, string.Join("; ", notes));
        }

        return scene;
    }

    private static void Validate(Problem problem, string fileName, HashSet<string> patternIds)
    {
        // The slug is the URL segment, so a mismatch here means a link that
        // resolves to nothing. Cheap to catch, annoying to debug later.
        if (!string.Equals(problem.Slug, fileName, StringComparison.Ordinal))
        {
            throw new InvalidDataException(
                $"Problem '{fileName}.json' declares slug '{problem.Slug}'. They must match.");
        }

        if (!patternIds.Contains(problem.Pattern))
        {
            throw new InvalidDataException(
                $"Problem '{fileName}' has pattern '{problem.Pattern}', which is not in patterns.json.");
        }

        if (!ValidDifficulties.Contains(problem.Difficulty, StringComparer.Ordinal))
        {
            throw new InvalidDataException(
                $"Problem '{fileName}' has difficulty '{problem.Difficulty}'. Expected one of {string.Join(", ", ValidDifficulties)}.");
        }

        if (!ValidCompares.Contains(problem.Compare, StringComparer.Ordinal))
        {
            throw new InvalidDataException(
                $"Problem '{fileName}' has compare '{problem.Compare}'. Expected one of {string.Join(", ", ValidCompares)}.");
        }

        if (problem.Tests.Count == 0)
        {
            throw new InvalidDataException($"Problem '{fileName}' has no test cases.");
        }

        // Each test has to supply exactly one argument per declared parameter,
        // otherwise the Phase 3 harness cannot bind the call at all.
        var expectedArity = problem.Solution.Parameters.Count;
        foreach (var test in problem.Tests)
        {
            if (test.Args.Count != expectedArity)
            {
                throw new InvalidDataException(
                    $"Problem '{fileName}' test '{test.Name}' has {test.Args.Count} args but the signature declares {expectedArity} parameters.");
            }
        }
    }

    public IReadOnlyList<PatternMeta> Patterns => _patterns;

    public Problem? Find(string slug) => _problems.GetValueOrDefault(slug);

    /// <summary>
    /// The committed hints for a problem, in unlock order. Empty when the problem
    /// has no hints file yet, which the client reads as "ask Claude instead".
    /// </summary>
    public IReadOnlyList<AuthoredHint> AuthoredHints(string slug) =>
        _authoredHints.GetValueOrDefault(slug) ?? [];

    /// <summary>
    /// Standalone Learn scenes, by filename. Exposed for the tests rather than
    /// for any endpoint: the client reads these files through the bundler.
    /// </summary>
    public IReadOnlyDictionary<string, Scene> TopicScenes => _topicScenes;

    /// <summary>
    /// Problems grouped by pattern, in pattern order, with empty patterns dropped
    /// so the Practice page does not render headings with nothing under them.
    /// </summary>
    public IReadOnlyList<PatternGroup> GroupedByPattern()
    {
        var bySlug = _problems.Values
            .GroupBy(p => p.Pattern, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.Ordinal);

        return
        [
            .. _patterns
                .Where(pattern => bySlug.ContainsKey(pattern.Id))
                .Select(pattern => new PatternGroup(
                    pattern.Id,
                    pattern.Title,
                    pattern.Blurb,
                    pattern.Order,
                    [
                        .. bySlug[pattern.Id]
                            .OrderBy(p => p.LeetcodeId ?? int.MaxValue)
                            .ThenBy(p => p.Title, StringComparer.Ordinal)
                            .Select(ToSummary)
                    ]))
        ];
    }

    private static ProblemSummary ToSummary(Problem p) =>
        new(p.Slug, p.Title, p.Difficulty, p.Pattern, p.LeetcodeId);
}
