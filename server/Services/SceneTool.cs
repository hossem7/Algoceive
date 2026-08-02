using System.Text.Json;
using Anthropic.Models.Messages;

namespace Algoceive.Server.Services;

/// <summary>
/// The render_scene tool Claude calls to emit an animation.
/// </summary>
/// <remarks>
/// A tool rather than a JSON output format, because the two have very different
/// feels. With a tool, the prose streams token by token into the panel while the
/// scene arrives separately as a tool use block. Wrapping both in one JSON
/// object would leave the client rendering partial JSON, and the prose would
/// only appear once the whole object closed.
///
/// The schema is a raw dictionary rather than the SDK's typed builder because
/// strict mode requires <c>additionalProperties: false</c> on every object, and
/// that keyword has no typed setter. Written as one JSON literal it also stays
/// readable next to the field documentation in <see cref="TutorPrompt"/>.
/// </remarks>
public static class SceneTool
{
    public const string Name = "render_scene";

    /// <summary>
    /// Every property is required and non-nullable, which is what strict mode
    /// wants and what lets <see cref="SceneValidator"/> assume presence and
    /// worry only about ranges. Absence is a sentinel: -1 for indices, 0 for
    /// line numbers.
    /// </summary>
    private const string Schema = """
        {
          "type": "object",
          "additionalProperties": false,
          "required": ["sceneType", "title", "data", "steps"],
          "properties": {
            "sceneType": {
              "type": "string",
              "enum": ["array", "slidingWindow"],
              "description": "Which renderer draws this scene."
            },
            "title": {
              "type": "string",
              "description": "A few words naming what the animation shows."
            },
            "data": {
              "type": "array",
              "items": { "type": "string" },
              "description": "The collection being visualised, as display labels. Four to eight entries reads best."
            },
            "steps": {
              "type": "array",
              "description": "Frames in play order. Six minimum, twenty maximum. A single-frame or placeholder scene is invalid — the player has nothing to play.",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": ["caption", "highlight", "pointers", "vars", "windowStart", "windowEnd", "codeLine"],
                "properties": {
                  "caption": {
                    "type": "string",
                    "description": "Why this frame happened, in the reader's terms rather than the code's."
                  },
                  "highlight": {
                    "type": "array",
                    "items": { "type": "integer" },
                    "description": "Indices into data to emphasise. Empty when nothing stands out."
                  },
                  "pointers": {
                    "type": "array",
                    "description": "Named cursors drawn beneath their cell.",
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": ["name", "index"],
                      "properties": {
                        "name": { "type": "string", "description": "Short label, such as L, R, lo, hi, i." },
                        "index": {
                          "type": "integer",
                          "description": "Index into data. -1 for not yet placed, data length for walked off the end."
                        }
                      }
                    }
                  },
                  "vars": {
                    "type": "array",
                    "description": "Values worth watching change, shown beside the frame.",
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": ["name", "value"],
                      "properties": {
                        "name": { "type": "string" },
                        "value": { "type": "string", "description": "Already formatted for display." }
                      }
                    }
                  },
                  "windowStart": {
                    "type": "integer",
                    "description": "Inclusive start of the shaded span, or -1 for no window."
                  },
                  "windowEnd": {
                    "type": "integer",
                    "description": "Inclusive end of the shaded span, or -1 for no window."
                  },
                  "codeLine": {
                    "type": "integer",
                    "description": "1-based line in your fenced code block this frame executes, or 0 when there is no code block."
                  }
                }
              }
            }
          }
        }
        """;

    public static readonly Tool Definition = new()
    {
        Name = Name,
        Description =
            "Emit the animation that accompanies this hint. Call exactly once per response. "
            + "The app animates the trace with prebuilt renderers, so the scene is data, not drawing.",
        InputSchema = InputSchema.FromRawUnchecked(
            JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(Schema)!),
        // Guarantees the input validates against the schema by construction, so
        // SceneValidator only has to police ranges the API does not enforce.
        Strict = true,
    };
}
