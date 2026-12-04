import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/**
 * A step is one row the user might want to expand: a command, an edit, a read. It carries only
 * what is needed to draw one line, never the payload.
 */
export const digestStepSchema = z.object({
  seq: z.number().int().nonnegative(),
  kind: z.enum(["command", "edit", "read", "search", "browser", "tool", "thought", "error"]),
  label: z.string(),
  status: z.enum(["running", "completed", "failed", "canceled", "unknown"]),
  bytes: z.number().int().nonnegative(),
});

export const digestTurnSchema = z.object({
  id: z.string(),
  at: z.string(),
  prompt: z.string(),
  reply: z.string(),
  replyTruncated: z.boolean(),
  steps: z.array(digestStepSchema),
});

export const digestReadRpc = defineRpc({
  name: "digest.turns",
  input: z.object({
    agentId: z.string(),
    limit: z.number().int().positive().max(200).optional(),
  }),
  output: z.object({
    turns: z.array(digestTurnSchema),
    /** Bytes the full page would have carried, for the "saved" line in the panel. */
    fullBytes: z.number().int().nonnegative(),
    digestBytes: z.number().int().nonnegative(),
    hasOlder: z.boolean(),
    /** Cursor epoch, echoed back so a step can be fetched without re-reading the page. */
    epoch: z.string(),
  }),
});

export const digestStepRpc = defineRpc({
  name: "digest.step",
  input: z.object({
    agentId: z.string(),
    seq: z.number().int().nonnegative(),
    epoch: z.string(),
    maxBytes: z.number().int().positive().max(512 * 1024).optional(),
  }),
  output: z.object({
    text: z.string(),
    truncated: z.boolean(),
    bytes: z.number().int().nonnegative(),
  }),
});
