import {
  type PluginAgentPanelProps,
  useRpc,
} from "@getpaseo/plugin/client";
import type { PluginTheme } from "@getpaseo/plugin";
import { Loading } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { digestReadRpc, digestStepRpc } from "../shared/digest";

const KIND_ICON: Record<string, string> = {
  command: "▸",
  edit: "✎",
  read: "▤",
  search: "⌕",
  browser: "◫",
  tool: "•",
  thought: "…",
  error: "!",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function DigestView({
  agentId,
  theme,
  compact,
}: {
  agentId: string;
  theme: PluginTheme;
  compact: boolean;
}) {
  const read = useRpc(digestReadRpc);
  const readStep = useRpc(digestStepRpc);
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ready"; data: Awaited<ReturnType<typeof read>> }
  >({ status: "loading" });
  const [openStep, setOpenStep] = useState<number | null>(null);
  const [stepText, setStepText] = useState<Record<number, string>>({});
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    read({ agentId })
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: "error", message: String(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [agentId, read, reloadKey]);

  const toggle = useCallback(
    async (seq: number) => {
      if (openStep === seq) {
        setOpenStep(null);
        return;
      }
      setOpenStep(seq);
      if (stepText[seq] !== undefined || state.status !== "ready") return;
      setStepText((current) => ({ ...current, [seq]: "Loading…" }));
      try {
        const result = await readStep({
          agentId,
          seq,
          epoch: state.data.epoch,
        });
        setStepText((current) => ({ ...current, [seq]: result.text }));
      } catch (error) {
        setStepText((current) => ({ ...current, [seq]: String(error) }));
      }
    },
    [agentId, openStep, readStep, state, stepText],
  );

  const styles = useMemo(
    () => ({
      root: { flex: 1, backgroundColor: theme.colors.surface0 },
      scroll: { padding: compact ? 12 : 20, gap: 18 },
      header: { gap: 4 },
      title: { color: theme.colors.foreground, fontSize: 15, fontWeight: "600" as const },
      meta: { color: theme.colors.foregroundMuted, fontSize: 12 },
      turn: { gap: 6, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
      prompt: { color: theme.colors.foregroundMuted, fontSize: 13 },
      reply: { color: theme.colors.foreground, fontSize: 14, lineHeight: 21 },
      steps: { gap: 2, marginTop: 4 },
      step: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 8,
        paddingVertical: 5,
        paddingHorizontal: 6,
        borderRadius: 6,
      },
      stepIcon: { color: theme.colors.foregroundMuted, fontSize: 12, width: 14 },
      stepLabel: { color: theme.colors.foregroundMuted, fontSize: 12, flex: 1 },
      stepFailed: { color: theme.colors.statusDanger },
      detail: {
        marginLeft: 22,
        marginTop: 4,
        padding: 8,
        borderRadius: 6,
        backgroundColor: theme.colors.surface1,
      },
      detailText: {
        color: theme.colors.foreground,
        fontSize: 12,
        lineHeight: 17,
      },
      button: {
        alignSelf: "flex-start" as const,
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: theme.colors.border,
      },
      buttonText: { color: theme.colors.foreground, fontSize: 12 },
      error: { color: theme.colors.statusDanger, fontSize: 13 },
    }),
    [theme, compact],
  );

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") {
    return (
      <View style={[styles.root, styles.scroll]}>
        <Text style={styles.error}>{state.message}</Text>
      </View>
    );
  }

  const { turns, fullBytes, digestBytes, hasOlder } = state.data;
  const saved = fullBytes > 0 ? Math.max(0, 100 - Math.round((digestBytes / fullBytes) * 100)) : 0;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Text style={styles.title}>Results</Text>
          <Text style={styles.meta}>
            {turns.length} turns · {formatBytes(digestBytes)} instead of {formatBytes(fullBytes)}
            {saved > 0 ? ` (${saved}% less)` : ""}
          </Text>
        </View>
        {hasOlder ? (
          <Pressable style={styles.button} onPress={() => setReloadKey((value) => value + 1)}>
            <Text style={styles.buttonText}>Refresh</Text>
          </Pressable>
        ) : null}
        {turns.map((turn) => (
          <View key={turn.id} style={styles.turn}>
            {turn.prompt ? (
              <Text style={styles.prompt} numberOfLines={3}>
                {formatTime(turn.at)} · {turn.prompt}
              </Text>
            ) : null}
            {turn.reply ? (
              <Text style={styles.reply}>
                {turn.reply}
                {turn.replyTruncated ? " …" : ""}
              </Text>
            ) : (
              <Text style={styles.meta}>No reply yet.</Text>
            )}
            {turn.steps.length > 0 ? (
              <View style={styles.steps}>
                {turn.steps.map((step) => (
                  <View key={step.seq}>
                    <Pressable style={styles.step} onPress={() => void toggle(step.seq)}>
                      <Text style={styles.stepIcon}>{KIND_ICON[step.kind] ?? "•"}</Text>
                      <Text
                        style={[styles.stepLabel, step.status === "failed" ? styles.stepFailed : null]}
                        numberOfLines={1}
                      >
                        {step.label}
                      </Text>
                      <Text style={styles.stepLabel}>{formatBytes(step.bytes)}</Text>
                    </Pressable>
                    {openStep === step.seq ? (
                      <View style={styles.detail}>
                        <Text style={styles.detailText}>{stepText[step.seq] ?? "Loading…"}</Text>
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export function DigestPanel({ params, theme, layout }: PluginAgentPanelProps) {
  return <DigestView agentId={params.agentId} theme={theme} compact={layout.compact} />;
}
