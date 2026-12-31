import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
export const env = {
  ...process.env,
  DO_NOT_TRACK: "1",
  AGENT_DEVICE_HOME: process.cwd() + "/ad",
  AGENT_DEVICE_STATE_DIR: process.cwd() + "/ad/state",
  AGENT_DEVICE_DAEMON_PORT: "48639",
  AGENT_DEVICE_RUNNER_PORT: "48640",
  AGENT_DEVICE_DAEMON_IDLE_TIMEOUT_MS: "180000",
};
export async function connect(ad) {
  const c = new Client({ name: "keys", version: "1" });
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ad
        ? [process.env.AGENT_ENTRY || "node_modules/agent-device/bin/agent-device.mjs", "mcp"]
        : ["node_modules/appium-mcp/dist/index.js"],
      env,
      stderr: "inherit",
    }),
  );
  return c;
}
