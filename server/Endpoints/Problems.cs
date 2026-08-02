using Algoceive.Server.Services;

namespace Algoceive.Server.Endpoints;

public static class ProblemEndpoints
{
    public static void MapProblemEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/problems");

        // The list is grouped server side because the grouping and ordering are
        // content decisions, and the client should not have to reimplement them.
        group.MapGet("/", (ContentStore content) => Results.Ok(content.GroupedByPattern()))
             .WithName("ListProblems");

        group.MapGet("/{slug}", (string slug, ContentStore content) =>
        {
            var problem = content.Find(slug);
            return problem is null
                ? Results.NotFound(new { error = $"No problem with slug '{slug}'." })
                : Results.Ok(problem);
        }).WithName("GetProblem");

        // Separate from the problem payload because the hints are several times
        // the size of everything else on it, and a reader who never opens the
        // panel should not pay to download four animations.
        group.MapGet("/{slug}/authored-hints", (string slug, ContentStore content) =>
        {
            if (content.Find(slug) is null)
            {
                return Results.NotFound(new { error = $"No problem with slug '{slug}'." });
            }

            // An empty list is the normal answer for a problem whose hints have
            // not been written yet, so it is not a 404.
            return Results.Ok(content.AuthoredHints(slug));
        }).WithName("GetAuthoredHints");
    }
}
