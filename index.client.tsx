import type { PluginClientContext } from "@getpaseo/plugin/client";
import { DigestPanel } from "./client/digest-panel";
import { WorkspaceResults } from "./client/workspace-results";

export default function contribute(client: PluginClientContext) {
  const removeAgentPanel = client.addAgentPanel({
    id: "digest",
    title: "Results",
    icon: "ListChecks",
    Component: DigestPanel,
  });
  const removeWorkspacePanel = client.addWorkspacePanel({
    id: "results",
    title: "Results",
    icon: "ListChecks",
    locations: ["workspace", "explorer"],
    Component: WorkspaceResults,
  });
  return () => {
    removeWorkspacePanel();
    removeAgentPanel();
  };
}
