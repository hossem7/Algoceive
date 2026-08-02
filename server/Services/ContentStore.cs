using System.Collections.Frozen;
using System.Text.Json;
using Algoviz.Server.Models;

namespace Algoviz.Server.Services;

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

    private readonly FrozenDictionary<string, Problem> _problems;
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

        logger.LogInformation(
            "Loaded {ProblemCount} problems across {PatternCount} patterns from {Root}",
            _problems.Count, _patterns.Count, contentRoot);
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
