// Run from the project root against a dedicated Android emulator or iOS simulator.
import { connect } from "../client.mjs";
import { summarize, verifyContacts } from "./verify.mjs";
import { notes } from "./keyboard.mjs";
import * as seaGlass from "./sea-glass.mjs";
import * as brahms from "./brahms.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";

const [serial, folder, piece = "sea-glass"] = process.argv.slice(2);
if (!["sea-glass", "brahms"].includes(piece)) throw Error("Choose sea-glass or brahms");
const { performanceActions, score, title } = piece === "brahms" ? brahms : seaGlass;
const ios = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(serial);
if ((!ios && !/^emulator-\d+$/.test(serial)) || !folder)
  throw Error("Usage: node music/play.mjs DEVICE_ID OUTPUT [sea-glass|brahms]");
const adb = (...args) => execFileSync("adb", ["-s", serial, ...args], { encoding: "utf8" }).trim();
const pkg = "lab.touch.keys";
const files = (...args) => adb("shell", "run-as", pkg, ...args);
const docs = ios
  ? resolve(
      execFileSync("xcrun", ["simctl", "get_app_container", serial, "lab.touch.Keys", "data"], {
        encoding: "utf8",
      }).trim(),
      "Documents",
    )
  : null;
const read = (name) =>
  ios ? readFileSync(resolve(docs, name), "utf8").trim() : files("cat", "files/" + name);
const layout = () => JSON.parse(read("layout.json"));
const save = (name, data) => writeFileSync(resolve(folder, name), JSON.stringify(data) + "\n");
const automationName = ios ? "XCUITest" : process.env.DRIVER || "UiAutomator2";
mkdirSync(folder);
const client = await connect(false);
async function call(name, args) {
  const response = await client.callTool({ name, arguments: args }, undefined, {
    timeout: 180000,
  });
  const text = response.content.map((x) => x.text).join("");
  if (response.isError) throw Error(text);
  return text;
}
async function waitUntil(ready, label) {
  const deadline = performance.now() + 5000;
  while (!ready()) {
    if (performance.now() >= deadline) throw Error("Timed out waiting for " + label);
    await sleep(75);
  }
}

const perform = (actions) => call("appium_perform_actions", { actions });
let session,
  recording = false;
try {
  const capabilities = ios
    ? {
        platformName: "iOS",
        "appium:automationName": automationName,
        "appium:udid": serial,
        "appium:bundleId": "lab.touch.Keys",
        ...(process.env.WDA_URL ? { "appium:webDriverAgentUrl": process.env.WDA_URL } : {}),
        "appium:wdaLocalPort": 8264,
        "appium:mjpegServerPort": 9264,
        "appium:derivedDataPath": resolve(folder, "wda"),
        "appium:noReset": true,
        "appium:forceAppLaunch": true,
        "appium:shouldTerminateApp": false,
      }
    : {
        platformName: "Android",
        "appium:automationName": automationName,
        "appium:udid": serial,
        "appium:appPackage": pkg,
        "appium:appActivity": ".Main",
        "appium:noReset": true,
        "appium:forceAppLaunch": true,
        "appium:shouldTerminateApp": false,
        "appium:skipServerInstallation": process.env.CUSTOM === "1",
      };
  const result = await call("appium_session_management", {
    action: "create",
    platform: ios ? "ios" : "android",
    capabilities: JSON.stringify(capabilities),
    remoteServerUrl: process.env.APPIUM_URL || "http://127.0.0.1:4723",
  });
  session = result.match(/ID: (\S+)/)[1];
  if (!ios && ["UiAutomator2", "Espresso"].includes(automationName)) {
    const settings = {
      waitForIdleTimeout: 0,
      waitForSelectorTimeout: 0,
      actionAcknowledgmentTimeout: 0,
      scrollAcknowledgmentTimeout: 0,
    };
    await call("appium_driver_settings", { action: "update", settings });
    const applied = JSON.parse(await call("appium_driver_settings", { action: "get" }));
    for (const key in settings) assert.equal(applied[key], 0);
  }
  async function reset() {
    if (ios) writeFileSync(resolve(docs, "reset"), "");
    else files("touch", "files/reset");
    await waitUntil(
      () => (ios ? !existsSync(resolve(docs, "reset")) : !files("ls", "files").includes("reset")),
      "reset",
    );
  }
  await reset();
  // A reset acknowledgement also confirms that the relaunched app is listening.
  await waitUntil(
    () =>
      ios ? existsSync(resolve(docs, "layout.json")) : files("ls", "files").includes("layout.json"),
    "keyboard layout",
  );
  const first = layout();
  assert(first.chromatic?.length, "Install the two-octave Playground build first");
  if (first.chromatic.length === 13) {
    await perform([
      {
        type: "pointer",
        id: "range",
        parameters: { pointerType: "touch" },
        actions: [
          {
            type: "pointerMove",
            origin: "viewport",
            duration: 0,
            ...first.range,
          },
          { type: "pointerDown", button: 0 },
          { type: "pause", duration: 90 },
          { type: "pointerUp", button: 0 },
        ],
      },
    ]);
    await waitUntil(() => layout().chromatic?.length === 25, "two-octave layout");
  }
  const board = layout();
  const actions = performanceActions(board);
  save("layout.json", board);
  save("actions.json", actions);
  if (process.env.CHECK_KEYS === "1") {
    await perform([
      {
        type: "pointer",
        id: "scale",
        parameters: { pointerType: "touch" },
        actions: board.chromatic.flatMap(({ x, y }, i) => [
          ...(i ? [{ type: "pause", duration: 80 }] : []),
          { type: "pointerMove", origin: "viewport", duration: 0, x, y },
          { type: "pointerDown", button: 0 },
          { type: "pause", duration: 100 },
          { type: "pointerUp", button: 0 },
        ]),
      },
    ]);
    await sleep(400);
    const scale = read("events.ndjson").split("\n").map(JSON.parse);
    save("scale.json", scale);
    verifyContacts(
      scale,
      notes.map((_, i) => [i]),
    );
    await reset();
  }
  if (!ios && process.env.RECORD === "1") {
    adb("emu", "screenrecord", "start", "--time-limit", "45", resolve(folder, "performance.webm"));
    recording = true;
    await sleep(1400);
  }
  const start = performance.now();
  await perform(actions);
  const callMs = performance.now() - start;
  await sleep(850);
  const events = read("events.ndjson").split("\n").map(JSON.parse);
  save("events.json", events);
  const timing = summarize(events, actions, score);
  const summary = {
    title,
    automationName,
    ...timing,
    spanMs: (timing.receipt ?? timing.event).spanMs,
    callMs,
  };
  save("summary.json", summary);
  console.log(summary);
} finally {
  try {
    if (recording) adb("emu", "screenrecord", "stop");
  } finally {
    try {
      if (session)
        await call("appium_session_management", {
          action: "delete",
          sessionId: session,
        });
    } finally {
      await client.close();
    }
  }
}
