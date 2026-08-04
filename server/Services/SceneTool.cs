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
          "required": ["sceneType", "title", "data", "edges", "columns", "steps"],
          "properties": {
            "sceneType": {
              "type": "string",
              "enum": ["array", "slidingWindow", "stack", "linkedList", "tree", "graph", "grid", "dpTable"],
              "description": "Which renderer draws this scene."
            },
            "title": {
              "type": "string",
              "description": "A few words naming what the animation shows."
            },
            "data": {
              "type": "array",
              "items": { "type": "string" },
              "description": "The nodes or cells being visualised, as display labels. Four to eight reads best for a row; a grid may use more. For tree and graph this is the node list, and an edge refers to a node by its position here."
            },
            "edges": {
              "type": "array",
              "description": "Links between entries of data, for tree and graph only. Empty for every other sceneType. A tree is edges from parent to child; the root is the node nothing points at.",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": ["from", "to", "label"],
                "properties": {
                  "from": { "type": "integer", "description": "Index into data." },
                  "to": { "type": "integer", "description": "Index into data." },
                  "label": { "type": "string", "description": "Weight or name, or empty when the edge needs neither." }
                }
              }
            },
            "columns": {
              "type": "integer",
              "description": "Row width for grid and dpTable, which read data row major. 0 for every other sceneType."
            },
            "steps": {
              "type": "array",
              "description": "Frames in play order. Six minimum, twenty maximum. A single-frame or placeholder scene is invalid — the player has nothing to play.",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": ["caption", "cells", "highlight", "pointers", "vars", "windowStart", "windowEnd", "codeLine"],
                "properties": {
                  "caption": {
                    "type": "string",
                    "description": "Why this frame happened, in the reader's terms rather than the code's."
                  },
                  "cells": {
                    "type": "array",
                    "items": { "type": "string" },
                    "description": "What the structure holds on this frame, replacing data. Empty when the contents did not change. Use it when the values are what moves: a stack pushing and popping, a dpTable filling in, a linked list rewiring. Leave it empty for an array walk, where only the pointers move."
                  },
                  "highlight": {
                    "type": "array",
                    "items": { "type": "integer" },
                    "description": "Indices to emphasise, into this frame's cells when it has any and into data otherwise. Empty when nothing stands out."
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
