using Algoceive.Server.Data;
using Algoceive.Server.Endpoints;
using Algoceive.Server.Services;
using Anthropic;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();

// In development the Vite dev server proxies /api to us, so the browser sees
// a single origin and no CORS is involved. This policy exists for the
// deployed setup, where the client and API sit on different hosts.
const string ClientCors = "client";
builder.Services.AddCors(options =>
{
    options.AddPolicy(ClientCors, policy =>
    {
        var origins = builder.Configuration
            .GetSection("Cors:AllowedOrigins")
            .Get<string[]>() ?? [];

        policy.WithOrigins(origins)
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(builder.Configuration.GetConnectionString("Default")
        ?? "Data Source=algoceive.db"));

// Content is read once at startup and held in memory, so it is a singleton.
// A bad content file throws here and the app refuses to start, which is the
// behaviour we want: broken content should never reach a page.
builder.Services.AddSingleton(sp => new ContentStore(
    ContentPath.Resolve(builder.Configuration, builder.Environment.ContentRootPath),
    sp.GetRequiredService<ILogger<ContentStore>>()));

// The key comes from user secrets locally and host secrets when deployed, and
// is never read from a committed file. Registering the client unconditionally
// keeps startup working without one: the hint endpoint checks for a key and
// returns a 503 explaining how to set it, which is a better first run than a
// crash on boot. An unset ApiKey falls through to ANTHROPIC_API_KEY.
builder.Services.AddSingleton(_ =>
{
    var apiKey = builder.Configuration["Anthropic:ApiKey"];
    return string.IsNullOrWhiteSpace(apiKey)
        ? new AnthropicClient()
        : new AnthropicClient { ApiKey = apiKey };
});

builder.Services.AddSingleton<ClaudeClient>();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.Migrate();
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors(ClientCors);

app.MapHealthEndpoints();
app.MapProblemEndpoints();
app.MapBufferEndpoints();
app.MapHintEndpoints();

app.Run();

/// <summary>
/// Finds the content directory. It sits beside the server project rather than
/// inside it, because the client also reads content/topics at build time.
/// </summary>
internal static class ContentPath
{
    public static string Resolve(IConfiguration configuration, string contentRootPath)
    {
        var configured = configuration["Content:Path"];
        if (!string.IsNullOrWhiteSpace(configured))
        {
            return Path.GetFullPath(configured, contentRootPath);
        }

        // Walk up from the server project looking for the repo's content folder.
        // This keeps `dotnet run` working regardless of the current directory.
        var dir = new DirectoryInfo(contentRootPath);
        for (var depth = 0; dir is not null && depth < 6; depth++, dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, "content");
            if (File.Exists(Path.Combine(candidate, "patterns.json")))
            {
                return candidate;
            }
        }

        throw new DirectoryNotFoundException(
            $"Could not locate a content directory above '{contentRootPath}'. Set Content:Path.");
    }
}
