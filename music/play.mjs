// Run from the project root against a dedicated Android emulator or iOS simulator.
import { connect } from "../client.mjs";
import { performanceActions, score } from "./sea-glass.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";

const [serial, folder] = process.argv.slice(2);
const ios = /^[0-9a-f-]{36}$/i.test(serial);
if ((!ios && !/^emulator-\d+$/.test(serial)) || !folder)
  throw Error("Usage: node music/play.mjs DEVICE_ID OUTPUT");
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
  const response = await client.callTool({ name, arguments: args }, undefined, { timeout: 180000 });
  const text = response.content.map((x) => x.text).join("");
  if (response.isError) throw Error(text);
  return text;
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
  if (automationName === "UiAutomator2") {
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
  await sleep(1300);
  const first = layout();
  if (first.chromatic.length === 13) {
    await perform([
      {
        type: "pointer",
        id: "range",
        parameters: { pointerType: "touch" },
        actions: [
          { type: "pointerMove", origin: "viewport", duration: 0, ...first.range },
          { type: "pointerDown", button: 0 },
          { type: "pause", duration: 90 },
          { type: "pointerUp", button: 0 },
        ],
      },
    ]);
    await sleep(350);
  }
  const board = layout();
  const actions = performanceActions(board);
  save("layout.json", board);
  save("actions.json", actions);
  async function reset() {
    if (ios) writeFileSync(resolve(docs, "reset"), "");
    else files("touch", "files/reset");
    await sleep(400);
    assert(ios ? !existsSync(resolve(docs, "reset")) : !files("ls", "files").includes("reset"));
  }
  await reset();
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
    assert.deepEqual(
      scale.filter((e) => e.phase === "began").map((e) => e.key),
      board.chromatic.map((k) => k.key),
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
  assert.equal(events.length, score.length * 6);
  const ids = new Set();
  score.forEach(({ keys }, i) => {
    const group = events.slice(i * 6, i * 6 + 6);
    assert.deepEqual(
      group.map((e) => e.active),
      [1, 2, 3, 2, 1, 0],
    );
    assert.deepEqual(
      group
        .slice(0, 3)
        .map((e) => e.key)
        .sort(),
      keys.map((k) => board.chromatic[k].key).sort(),
    );
    for (const e of group.slice(0, 3)) {
      assert.equal(e.phase, "began");
      assert(!ids.has(e.id));
      ids.add(e.id);
      assert(
        group.slice(3).some((up) => up.id === e.id && up.phase === "ended" && up.key === e.key),
      );
    }
  });
  const summary = {
    title: "Sea Glass",
    automationName,
    chords: score.length,
    contacts: ids.size,
    events: events.length,
    spanMs: ios
      ? Math.round((events.at(-1).t - events[0].t) * 1000)
      : events.at(-1).receivedMs - events[0].receivedMs,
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
        await call("appium_session_management", { action: "delete", sessionId: session });
    } finally {
      await client.close();
    }
  }
}
