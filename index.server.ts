import type { PluginServerContext } from "@getpaseo/plugin/server";
import { digestReadRpc, digestStepRpc } from "./shared/digest";
import { readDigest, readStep } from "./server/digest";

export default function contribute(server: PluginServerContext) {
  server.handle(digestReadRpc, (input, context) => readDigest(context, input));
  server.handle(digestStepRpc, (input, context) => readStep(context, input));
  return () => {};
}
