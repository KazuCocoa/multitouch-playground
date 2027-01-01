import * as afterglow from "./afterglow.mjs";
// Run from the project root against a dedicated Android emulator or iOS simulator.
import { connect } from "../client.mjs";
import { summarize, verifyContacts } from "./verify.mjs";
import { notes } from "./keyboard.mjs";
import * as seaGlass from "./sea-glass.mjs";
import * as canon from "./canon.mjs";
import * as extended from "./canon-long.mjs";
import * as bee from "./bee.mjs";
import * as brahms from "./brahms.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";

const [serial, folder, piece = "sea-glass"] = process.argv.slice(2);
const pieces = new Map([
  ["sea-glass", seaGlass],
  ["brahms", brahms],
  ["bee", bee],
  ["afterglow", afterglow],
  ["canon", canon],
  ["canon-long", extended],
]);
if (!pieces.has(piece))
  throw Error("Choose sea-glass, brahms, bee, afterglow, canon or canon-long");
const { performanceActions, batches, score, title, verify } = pieces.get(piece);
const ios = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(serial);
if ((!ios && !/^emulator-\d+$/.test(serial)) || !folder)
  throw Error(
    "Usage: node music/play.mjs DEVICE_ID OUTPUT [sea-glass|brahms|bee|afterglow|canon|canon-long]",
  );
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
    save("settings.json", Object.fromEntries(Object.keys(settings).map((k) => [k, applied[k]])));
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
  let first = layout();
  assert(first.chromatic?.length, "Install the latest Playground build first");
  const target = piece.startsWith("canon") ? 37 : 25;
  for (let attempt = 0; first.chromatic.length !== target && attempt < 2; attempt++) {
    const oldCount = first.chromatic.length;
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
    await waitUntil(() => layout().chromatic?.length !== oldCount, "keyboard range change");
    first = layout();
  }
  const board = layout();
  assert.equal(board.chromatic.length, target, "Unsupported keyboard range");
  const actions = batches
    ? batches(board, process.env.CONTINUOUS === "1")
    : performanceActions(board);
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
    if (target === 37) {
      assert.equal(scale.length, 74);
      board.chromatic.forEach(({ key, x, y }, i) => {
        const [down, up] = scale.slice(i * 2, i * 2 + 2);
        assert.deepEqual([down.phase, down.key, down.x, down.y], ["began", key, x, y]);
        assert.deepEqual([up.phase, up.key, up.id], ["ended", key, down.id]);
      });
    } else {
      verifyContacts(
        scale,
        notes.map((_, i) => [i]),
      );
    }
    await reset();
  }
  if (!ios && process.env.RECORD === "1") {
    adb(
      "emu",
      "screenrecord",
      "start",
      "--time-limit",
      piece === "canon-long" ? "160" : "45",
      resolve(folder, "performance.webm"),
    );
    recording = true;
    await sleep(1400);
  }
  const start = performance.now();
  for (const batch of batches ? actions : [actions]) await perform(batch);
  const callMs = performance.now() - start;
  await sleep(850);
  const events = read("events.ndjson").split("\n").map(JSON.parse);
  save("events.json", events);
  const timing = verify ? verify(events, board) : summarize(events, actions, score);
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
