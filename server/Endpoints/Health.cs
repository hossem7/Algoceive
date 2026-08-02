namespace Algoceive.Server.Endpoints;

public static class HealthEndpoints
{
    public static void MapHealthEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/health", () => Results.Ok(new HealthResponse(
            Status: "ok",
            Service: "algoceive-server",
            Time: DateTimeOffset.UtcNow)))
           .WithName("GetHealth");
    }
}

public record HealthResponse(string Status, string Service, DateTimeOffset Time);
