import OBR from "@owlbear-rodeo/sdk";
import { startReconciler } from "./reconcile";
import { registerTool } from "./tool";

OBR.onReady(() => {
  registerTool().catch((e) => console.error("[spell-effects] tool setup failed", e));
  startReconciler();
});
