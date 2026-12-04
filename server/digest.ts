import type { RpcInput, RpcOutput } from "@getpaseo/plugin";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { digestReadRpc, digestStepRpc, type digestStepSchema } from "../shared/digest";
import type { z } from "zod";

type Step = z.infer<typeof digestStepSchema>;
// The plugin SDK owns the daemon client type. Importing `@getpaseo/client` here would add a
// runtime dependency the server bundle cannot resolve.
type PaseoApi = PluginHandlerContext["paseo"];
type AgentHandle = ReturnType<PaseoApi["agents"]["ref"]>;
type TimelinePage = Awaited<ReturnType<AgentHandle["timeline"]["refetch"]>>;
type Entry = TimelinePage["entries"][number];

const REPLY_LIMIT = 4_000;
const PROMPT_LIMIT = 2_000;
const DEFAULT_PAGE = 60;
const encoder = new TextEncoder();

function utf8Bytes(text: string): Uint8Array {
  return encoder.encode(text);
}

function byteLength(value: unknown): number {
  try {
    return utf8Bytes(JSON.stringify(value) ?? "").byteLength;
  } catch {
    return 0;
  }
}

/** Cut a string at a UTF-8 byte budget without splitting a code point. */
function clipToBytes(text: string, maxBytes: number): string {
  const bytes = utf8Bytes(text);
  if (bytes.byteLength <= maxBytes) return text;
  return new TextDecoder().decode(bytes.subarray(0, maxBytes));
}

function clip(text: string, limit: number): { text: string; truncated: boolean } {
  if (text.length <= limit) return { text, truncated: false };
  return { text: `${text.slice(0, limit)}…`, truncated: true };
}

/** One line describing a tool call, without its payload. */
function describeToolCall(item: Entry["item"]): { kind: Step["kind"]; label: string } {
  if (item.type !== "tool_call") return { kind: "tool", label: "tool" };
  const detail = item.detail as Record<string, unknown> | undefined;
  const type = typeof detail?.type === "string" ? detail.type : "";
  const name = item.name.toLowerCase();
  if (type === "shell" || name.includes("shell") || name.includes("bash")) {
    const command = typeof detail?.command === "string" ? detail.command : "";
    return { kind: "command", label: clip(command.replace(/\s+/g, " ").trim(), 160).text || "command" };
  }
  if (type === "write" || name.includes("write") || name.includes("edit") || name.includes("apply")) {
    const path = typeof detail?.path === "string" ? detail.path : "";
    return { kind: "edit", label: path ? clip(path, 160).text : "edit" };
  }
  if (type === "read" || name.includes("read")) {
    const path = typeof detail?.path === "string" ? detail.path : "";
    return { kind: "read", label: path ? clip(path, 160).text : "read" };
  }
  if (name.includes("grep") || name.includes("search") || name.includes("glob")) {
    return { kind: "search", label: clip(item.name, 160).text };
  }
  if (name.includes("browser") || name.includes("screenshot") || name.includes("playwright")) {
    return { kind: "browser", label: clip(item.name, 160).text };
  }
  return { kind: "tool", label: clip(item.name, 160).text };
}

function stepOf(entry: Entry): Step {
  const { item } = entry;
  const status =
    item.type === "tool_call"
      ? (item.status as Step["status"])
      : item.type === "error"
        ? "failed"
        : "completed";
  if (item.type === "tool_call") {
    const described = describeToolCall(item);
    return { seq: entry.seqEnd, kind: described.kind, label: described.label, status, bytes: byteLength(item) };
  }
  if (item.type === "reasoning") {
    return { seq: entry.seqEnd, kind: "thought", label: "thinking", status, bytes: byteLength(item) };
  }
  return {
    seq: entry.seqEnd,
    kind: item.type === "error" ? "error" : "tool",
    label: item.type === "error" ? clip(item.message, 160).text : item.type,
    status,
    bytes: byteLength(item),
  };
}

export async function readDigest(
  { paseo }: { paseo: PaseoApi },
  input: RpcInput<typeof digestReadRpc>,
): Promise<RpcOutput<typeof digestReadRpc>> {
  const page = await paseo.agents.ref(input.agentId).timeline.refetch({
    direction: "tail",
    limit: input.limit ?? DEFAULT_PAGE,
    projection: "projected",
  });

  const turns: Array<{
    id: string;
    at: string;
    prompt: string;
    reply: string;
    replyTruncated: boolean;
    steps: Step[];
  }> = [];
  let current: (typeof turns)[number] | null = null;

  for (const entry of page.entries) {
    const { item } = entry;
    if (item.type === "user_message") {
      current = {
        id: `${entry.seqStart}`,
        at: entry.timestamp,
        prompt: clip(item.text, PROMPT_LIMIT).text,
        reply: "",
        replyTruncated: false,
        steps: [],
      };
      turns.push(current);
      continue;
    }
    if (!current) {
      current = {
        id: `${entry.seqStart}`,
        at: entry.timestamp,
        prompt: "",
        reply: "",
        replyTruncated: false,
        steps: [],
      };
      turns.push(current);
    }
    if (item.type === "assistant_message") {
      const clipped = clip(item.text, REPLY_LIMIT);
      current.reply = current.reply ? `${current.reply}\n\n${clipped.text}` : clipped.text;
      current.replyTruncated = current.replyTruncated || clipped.truncated;
      continue;
    }
    if (item.type === "error" || item.type === "notification") {
      current.steps.push({
        seq: entry.seqEnd,
        kind: item.type === "error" ? "error" : "tool",
        label: clip(item.type === "error" ? item.message : item.message, 160).text,
        status: item.type === "error" ? "failed" : "completed",
        bytes: byteLength(item),
      });
      continue;
    }
    if (item.type === "reasoning" || item.type === "tool_call") {
      current.steps.push(stepOf(entry));
    }
  }

  const fullBytes = page.entries.reduce((sum, entry) => sum + byteLength(entry.item), 0);
  const digestBytes = byteLength(turns);
  return { turns, fullBytes, digestBytes, hasOlder: page.hasOlder, epoch: page.epoch };
}

export async function readStep(
  { paseo }: { paseo: PaseoApi },
  input: RpcInput<typeof digestStepRpc>,
): Promise<RpcOutput<typeof digestStepRpc>> {
  const maxBytes = input.maxBytes ?? 128 * 1024;
  const page = await paseo.agents.ref(input.agentId).timeline.refetch({
    direction: "after",
    cursor: { epoch: input.epoch, seq: Math.max(0, input.seq - 1) },
    limit: 1,
    projection: "canonical",
  });
  const entry = page.entries.find((candidate) => candidate.seqEnd >= input.seq) ?? page.entries[0];
  if (!entry) return { text: "That step is no longer in the timeline.", truncated: false, bytes: 0 };

  const item = entry.item;
  const text =
    item.type === "tool_call"
      ? renderToolCall(item)
      : item.type === "reasoning"
        ? item.text
        : item.type === "assistant_message"
          ? item.text
          : item.type === "user_message"
            ? item.text
            : item.type === "error"
              ? item.message
              : item.type === "notification"
                ? item.message
                : JSON.stringify(item, null, 2);

  const bytes = utf8Bytes(text).byteLength;
  if (bytes <= maxBytes) return { text, truncated: false, bytes };
  return { text: `${clipToBytes(text, maxBytes)}\n…[truncated]`, truncated: true, bytes };
}

function renderToolCall(item: Extract<Entry["item"], { type: "tool_call" }>): string {
  const detail = item.detail as Record<string, unknown> | undefined;
  const lines: string[] = [];
  if (typeof detail?.command === "string") lines.push(`$ ${detail.command}`);
  if (typeof detail?.path === "string") lines.push(detail.path);
  const output =
    typeof detail?.output === "string"
      ? detail.output
      : typeof detail?.text === "string"
        ? detail.text
        : "";
  if (output) lines.push("", output);
  if (!lines.length) lines.push(JSON.stringify(item.detail, null, 2));
  return lines.join("\n");
}
