using Algoviz.Server.Services;

namespace Algoviz.Server.Endpoints;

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
    }
}
