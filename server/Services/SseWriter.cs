using System.Text.Json;

namespace Algoceive.Server.Services;

/// <summary>
/// Writes named server sent events to a response.
/// </summary>
/// <remarks>
/// Hand rolled rather than using an EventSource friendly helper because the
/// client opens this with fetch, not EventSource: EventSource cannot issue a
/// POST, and the hint request carries a body. The wire format is still standard
/// SSE, so the client side parser stays small.
/// </remarks>
public sealed class SseWriter(HttpResponse response)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public async Task OpenAsync(CancellationToken ct)
    {
        response.Headers.ContentType = "text/event-stream";
        response.Headers.CacheControl = "no-cache";
        // Nothing in the dev setup buffers, but the Vite proxy and any future
        // reverse proxy both honour this, and a buffered token stream defeats
        // the entire point of streaming.
        response.Headers["X-Accel-Buffering"] = "no";

        await response.Body.FlushAsync(ct);
    }

    public async Task SendAsync<T>(string name, T payload, CancellationToken ct)
    {
        var data = JsonSerializer.Serialize(payload, Json);

        await response.WriteAsync($"event: {name}\n", ct);
        await response.WriteAsync($"data: {data}\n\n", ct);
        await response.Body.FlushAsync(ct);
    }
}
