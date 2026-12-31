import { connect, env } from "./client.mjs";
import fs from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
const sim = (...args) =>
  execFileSync("xcrun", ["simctl", ...args], { encoding: "utf8" }).trim();
const session = "mtlab",
  out = process.env.OUT || "runs";
fs.mkdirSync(out, { recursive: true });
const read = (f) => fs.readFileSync(f, "utf8").trim();
const append = (f, data) =>
  fs.appendFileSync(out + "/" + f + ".jsonl", JSON.stringify(data) + "\n");
const move = (p, duration = 0) => ({
    type: "pointerMove",
    origin: "viewport",
    duration,
    ...p,
  }),
  pause = (duration) => ({ type: "pause", duration }),
  down = { type: "pointerDown", button: 0 },
  up = { type: "pointerUp", button: 0 };
async function run(device, tool) {
  const android = device === "Pixel6",
    app = android ? "lab.touch.keys" : "lab.touch.Keys";
  const udid = read(device + ".id"),
    ad = tool === "agent",
    start = performance.now();
  const adb = (...args) => execFileSync("adb", ["-s", udid, ...args]);
  const shell = (...args) =>
    adb("shell", "run-as", app, ...args)
      .toString()
      .trim();
  const c = await connect(ad),
    init = performance.now() - start;
  let id;
  async function call(name, args) {
    const input = { name, arguments: args },
      t = performance.now();
    const r = await c.callTool(input, undefined, { timeout: 240000 }),
      ms = performance.now() - t;
    const body = r.content.map((x) => x.text).join("");
    console.log(device, tool, name, Math.round(ms), body.slice(0, 260));
    return {
      ms,
      body,
      error: !!r.isError,
      req: Buffer.byteLength(JSON.stringify(input)),
      res: Buffer.byteLength(body),
      input,
    };
  }
  try {
    const caps = android
      ? {
          platformName: "Android",
          "appium:automationName": "UiAutomator2",
          "appium:udid": udid,
          "appium:appPackage": app,
          "appium:appActivity": ".Main",
          "appium:systemPort": 8289,
          "appium:noReset": true,
          "appium:forceAppLaunch": true,
          "appium:shouldTerminateApp": false,
        }
      : {
          platformName: "iOS",
          "appium:automationName": "XCUITest",
          "appium:udid": udid,
          "appium:bundleId": app,
          ...(process.env.MT_PROBE === "1"
            ? { "appium:webDriverAgentUrl": "http://127.0.0.1:8286", "appium:wdaLocalPort": 8286 }
            : { "appium:wdaLocalPort": device.startsWith("iPad") ? 8276 : 8277 }),
          "appium:mjpegServerPort": device.startsWith("iPad") ? 9276 : 9277,
          "appium:newCommandTimeout": 600,
          "appium:forceAppLaunch": true,
          "appium:noReset": true,
          "appium:shouldTerminateApp": false,
          "appium:derivedDataPath": process.cwd() + "/wda-" + device,
        };
    const open = ad
      ? await call("open", {
          session,
          ...(android
            ? { platform: "android", serial: udid }
            : { platform: "ios", udid }),
          app,
          relaunch: true,
        })
      : await call("appium_session_management", {
          action: "create",
          platform: android ? "android" : "ios",
          capabilities: JSON.stringify(caps),
          remoteServerUrl: "http://127.0.0.1:48761",
        });
    if (open.error) throw Error(open.body);
    id = ad ? session : open.body.match(/ID: (\S+)/)[1];
    append("setup", { device, tool, init, open: open.ms });
    await sleep(900);
    const dir = android
      ? "files/"
      : sim("get_app_container", udid, app, "data") + "/Documents/";
    const get = (f) => (android ? shell("cat", dir + f) : read(dir + f));
    const layout = JSON.parse(get("layout.json")),
      p = layout.points;
    console.log(layout);
    async function trial(task, i) {
      const [indices, d] = {
        tap: [[0, 2, 4], 100],
        hold: [[0, 2, 4], 800],
        four: [[0, 2, 4, 6], 500],
        five: [[0, 2, 4, 6, 7], 500],
        swap: [[0, 2, 4], 900],
        swipe: [[0, 2, 4], 500],
        photo: [[0, 2, 4], 3000],
      }[task];
      const points = indices.map((j) => p[j]),
        dy = -Math.round(layout.height * 0.18);
      if (android) shell("touch", dir + "reset");
      else fs.writeFileSync(dir + "reset", "");
      for (
        let j = 0;
        android
          ? shell("ls", dir).includes("reset")
          : fs.existsSync(dir + "reset");
        j++
      ) {
        if (j > 150) throw Error("reset timeout");
        await sleep(20);
      }
      const calls = [];
      if (task === "photo")
        setTimeout(
          () =>
            android
              ? fs.writeFileSync(
                  out + "/" + device + ".png",
                  execFileSync(
                    "adb",
                    ["-s", udid, "exec-out", "screencap", "-p"],
                    { maxBuffer: 10000000 },
                  ),
                )
              : sim("io", udid, "screenshot", out + "/" + device + ".png"),
          1200,
        );
      if (ad) {
        const tap = (points, holdMs) =>
          call("gesture", { session, kind: "tap", points, holdMs });
        if (task === "swap") {
          calls.push(await tap(points, 400));
          await sleep(100);
          calls.push(await tap([p[0], p[3], p[4]], 400));
        } else if (task === "swipe") {
          for (const origin of points)
            calls.push(
              await call("gesture", {
                session,
                kind: "pan",
                origin,
                delta: { x: 0, y: dy },
                durationMs: d,
              }),
            );
        } else calls.push(await tap(points, d));
      } else {
        let actions = points.map((pt, j) => {
          const steps = [move(pt), down];
          if (task === "swipe")
            steps.push(move({ ...pt, y: pt.y + dy }, d), up);
          else steps.push(pause(d), up);
          return {
            type: "pointer",
            id: "f" + j,
            parameters: { pointerType: "touch" },
            actions: steps,
          };
        });
        if (task === "swap") {
          // XCUITest Driver 13.17.9 removes explicit zero pauses, shifting
          // later shared ticks. Omit duration to keep the same zero-time slot.
          const z = android || process.env.MT_EXPLICIT_ZERO === "1"
            ? pause(0)
            : { type: "pause" };
          actions = [p[0], p[4], p[2], p[3]].map((pt, j) => ({
            type: "pointer",
            id: "f" + j,
            parameters: { pointerType: "touch" },
            actions:
              j === 3
                ? [
                    z,
                    z,
                    pause(400),
                    z,
                    pause(100),
                    move(pt),
                    down,
                    pause(400),
                    up,
                  ]
                : j === 2
                  ? [
                      move(pt),
                      down,
                      pause(400),
                      up,
                      pause(100),
                      z,
                      z,
                      pause(400),
                      z,
                    ]
                  : [
                      move(pt),
                      down,
                      pause(400),
                      z,
                      pause(100),
                      z,
                      z,
                      pause(400),
                      up,
                    ],
          }));
        }
        // Keep initial iOS contacts in keyboard order (C E G) and append F last.
        // This preserves the outer IDs on the tested iPad. XCTest can still
        // inject an extra F contact, which must remain visible to score.py.
        if (task === "swap" && !android && process.env.MT_ORIGINAL !== "1") {
          actions = [actions[0], actions[2], actions[1], actions[3]];
        }
        calls.push(await call("appium_perform_actions", { actions }));
      }
      await sleep(250);
      const events = get("events.ndjson")
        .split("\n")
        .filter(Boolean)
        .map(JSON.parse);
      console.log(
        task,
        i,
        events.length,
        events
          .filter((e) => e.phase !== "moved")
          .map((e) => [
            e.id,
            e.phase,
            e.key,
            Math.round((e.t - events[0].t) * 1000),
          ]),
      );
      append("raw", {
        device,
        tool,
        task,
        i,
        layout,
        calls: calls.map(({ body, ...r }) => r),
        events,
      });
    }
    await trial("tap", 0);
    for (let i = 1; i <= Number(process.env.N || 5); i++)
      for (const t of process.env.ONLY?.split(",") || [
        "tap",
        "hold",
        "four",
        "five",
        "swap",
        "swipe",
      ])
        await trial(t, i);
    if (!ad && process.env.PHOTO) {
      const video = device.startsWith("iPad")
        ? spawn(
            "xcrun",
            [
              "simctl",
              "io",
              udid,
              "recordVideo",
              "--codec=h264",
              out + "/demo.mov",
            ],
            { stdio: "inherit" },
          )
        : null;
      try {
        await sleep(700);
        await trial("photo", 0);
        if (video) for (const t of ["five", "swap", "swipe"]) await trial(t, 0);
      } finally {
        if (video && video.exitCode === null) {
          const done = new Promise((r) => video.once("exit", r));
          video.kill("SIGINT");
          await done;
        }
      }
    }
  } finally {
    try {
      if (id)
        await (ad
          ? call("close", { session })
          : call("appium_session_management", {
              action: "delete",
              sessionId: id,
            }));
    } finally {
      await c.close();
      if (ad)
        execFileSync(
          "node_modules/.bin/agent-device",
          ["daemon", "stop", "--clean"],
          { env },
        );
    }
  }
}
for (const pair of process.argv.slice(2)) await run(...pair.split("/"));
