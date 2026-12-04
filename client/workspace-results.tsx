import {
  type AgentRef,
  type PluginWorkspacePanelProps,
  useAgent,
  useAgents,
  useWorkspace,
} from "@getpaseo/plugin/client";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { DigestView } from "./digest-panel";

/**
 * A workspace-level entry point: pick an agent here, read its results here, without opening the
 * chat. On a phone that is the difference between a summary and the whole transcript.
 */
export function WorkspaceResults({ workspaceId, theme, layout, host }: PluginWorkspacePanelProps) {
  const workspace = useWorkspace(workspaceId);
  const agents = useAgents(
    useMemo(
      () => ({
        hosts: [host.id],
        where: (agent: { workspace: { id: string } }) => agent.workspace.id === workspaceId,
        orderBy: ["lastActivityAt", "desc"] as const,
      }),
      [host.id, workspaceId],
    ),
  );
  const [selected, setSelected] = useState<string | null>(null);
  const current = selected ?? agents[0]?.id ?? null;
  const agent = useAgent(current);

  const styles = useMemo(
    () => ({
      root: { flex: 1, backgroundColor: theme.colors.surface0 },
      body: { flex: 1 },
      picker: { maxHeight: 150, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
      pickerContent: { padding: layout.compact ? 8 : 12, gap: 2 },
      row: { paddingVertical: 7, paddingHorizontal: 8, borderRadius: 6 },
      rowActive: { backgroundColor: theme.colors.surface1 },
      rowTitle: { color: theme.colors.foreground, fontSize: 13 },
      rowMeta: { color: theme.colors.foregroundMuted, fontSize: 11 },
      empty: { color: theme.colors.foregroundMuted, fontSize: 13, padding: 16 },
    }),
    [theme, layout.compact],
  );

  const onSelect = useCallback((id: string) => setSelected(id), []);

  if (!current) {
    return (
      <View style={styles.root}>
        <Text style={styles.empty}>
          {workspace === null ? "Loading workspace…" : "No agents in this workspace yet."}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView style={styles.picker} contentContainerStyle={styles.pickerContent}>
        {agents.map((ref) => (
          <AgentRow
            key={ref.key}
            reference={ref}
            active={ref.id === current}
            theme={theme}
            onPress={onSelect}
          />
        ))}
      </ScrollView>
      <View style={styles.body}>
        <DigestView agentId={current} theme={theme} compact={layout.compact} />
      </View>
    </View>
  );
}

function AgentRow({
  reference,
  active,
  theme,
  onPress,
}: {
  reference: AgentRef;
  active: boolean;
  theme: PluginWorkspacePanelProps["theme"];
  onPress: (id: string) => void;
}) {
  const agent = useAgent(reference);
  const title = agent?.title?.trim() || agent?.id.slice(0, 8) || reference.id.slice(0, 8);
  return (
    <Pressable
      onPress={() => onPress(reference.id)}
      style={[
        { paddingVertical: 7, paddingHorizontal: 8, borderRadius: 6 },
        active ? { backgroundColor: theme.colors.surface1 } : null,
      ]}
    >
      <Text style={{ color: theme.colors.foreground, fontSize: 13 }} numberOfLines={1}>
        {title}
      </Text>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }} numberOfLines={1}>
        {agent?.status ?? ""}
      </Text>
    </Pressable>
  );
}
