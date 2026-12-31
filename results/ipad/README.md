# Physical iPad comparison

[Watch both recordings side by side](comparison.mp4) · [Touch logs and requests](raw.jsonl) · [Trial scores](trials.csv)

Both tools passed all 20 shared chord trials. Agent-device used smaller inputs and had lower median call times on those four tasks. Appium also changed E to F without releasing C or G and moved three fingers together in all five trials each. Agent-device's alternatives completed without MCP errors but reproduced neither gesture.

| Task | Appium passes | Median ms | agent-device passes | Median ms |
|---|---:|---:|---:|---:|
| C E G · 100 ms | 5/5 | 601 | 5/5 | 496 |
| C E G · 800 ms | 5/5 | 1,293 | 5/5 | 1,191 |
| Four keys · 500 ms | 5/5 | 1,022 | 5/5 | 883 |
| Five keys · 500 ms | 5/5 | 1,044 | 5/5 | 883 |
| E to F | 5/5 | 1,404 | 0/5 alternative | 1,652 |
| Three-finger swipe | 5/5 | 1,084 | 0/5 alternative | 2,602 |

On the change, Appium kept the original two outer contacts for a median 898.58 ms. The median of the per-trial E and F duration averages was 398.94 ms. Their median gap was 100.69 ms. The alternative lifted all three fingers and created three new IDs. For swipes, Appium peaked at three contacts and the alternative at one. A blank gap in the CSV means the contact set did not qualify for the continuity check.

The common chords started with zero timestamp spread on both tools. A five-note chord took one request each, 1,298 bytes for Appium and 176 bytes for agent-device. MCP connection and session open took 2.18 s and 5.67 s for Appium and 0.06 s and 7.99 s for agent-device in these runs.

## What ran

- One physical iPad mini (A17 Pro), iPadOS 27.3.1, portrait 744 × 1133 points. Both tools addressed the same installed piano, built from the [UIKit source](../../main.swift) with a [device patch](device.patch) for isolated files, reset tokens and the idle timer. C, E, F and G were at x = 79, 246, 330 and 413 respectively, all at y = 980.
- Appium MCP 3.27.1 sent `appium_perform_actions` to Appium 4.2.0 with [XCUITest Driver #3249 including #3248](https://github.com/appium/appium-xcuitest-driver/commit/9617e939524e63a92e27aed90886c01ca4c9bb49) and [appium-ios #403](https://github.com/appium/appium-ios/commit/49cd08a9d635feca269fbfb0c10232080226cf2f). The driver was unmodified. WDA had a signing identifier and one playback log statement. The live status advertised shared ticks. [Driver arrays](ticks.jsonl) match all 36 requests including two warm-ups and four filmed examples. [WDA logs](routes.txt) show Recap for chords and changes and ordinary synthesis for swipes. All 12 explicit zero pauses survived in each change. See the [simulator control](../../diagnosis/paired/README.md) for the released driver comparison.
- Agent-device 0.22.21 used MCP `open`, `gesture` and `close` with the native XCTest AgentDeviceRunner. The original CLI stopped before dispatch with `devtools_security_developer_mode_disabled`. On a **local copy**, we skipped only the CLI's DevToolsSecurity status check. macOS permissions and settings stayed unchanged. Xcode successfully launched the runner. To fit personal signing limits, we supplied the piano source as the runner's host app, removed the default host entry point and scene configuration, and raised the deployment target from 15.6 to 16. The runner logged synthesized gesture plans. Gesture and injection code stayed unchanged. These numbers describe this adapted setup.
- Both clients used MCP SDK 1.32.3 over stdio with fixed inputs and no model. Appium ran first. Each tool ran one excluded warm-up followed by five rounds of six tasks. A preliminary agent session overlapped with filming during an interim analysis. Both affected runs were discarded in full, then measurement and filming ran separately. [Film events](film.jsonl) are independent examples. The silent video aligns first visible presses, crops system bars, slows playback to half speed and holds shorter clips at the end. Screen refresh and capture can miss frames. Use the event timestamps for timing.
- Each trial wrote a fresh reset token, waited 160 ms, dispatched input and read the app's UITouch log via devicectl after 250 ms. [Scoring](../../score.py) checks the exact contact set, peak, final release, start spread ≤35 ms, hold error ≤60 ms and positions within 5 pt. Swipes must move 204 pt up with ≤10 pt drift and endpoint error. A change requires uninterrupted C and G, E up at 400 ms and F down after a 100 ±60 ms gap. The [agent schema](../gesture-schema.json) shares one hold across 2–5 taps and allows up to two pan pointers. We tested two 400 ms chord taps separated by a 100 ms client wait and three sequential 500 ms pans as alternatives. They cannot directly encode the requested continuity or simultaneity.
- [Trial CSV](trials.csv) and [summary CSV](summary.csv) include MCP call count, request bytes (compact JSON name and arguments), response text bytes and elapsed time (sum of MCP calls plus the explicit 100 ms wait). Setup, resets and log transfers are excluded. [Setup](setup.jsonl) records MCP connection and session open separately in ms. WDA was already running and agent build products were cached. These are single-session observations.

## Verify or rerun

From the repository root, verify saved evidence offline with Python 3.

```sh
python3 results/ipad/check.py
python3 score.py results/ipad
```

For a fresh run, use a trusted development iPad with Developer Mode, Xcode 27.3, signing capacity and a Mac configured for Xcode tests. Run `npm ci` at the repository root. In a scratch checkout apply `git apply results/ipad/device.patch` and build main.swift as a UIKit device app with scene support, then sign and install it. Keep it in portrait. Use dedicated bundle IDs. For the driver and WDA source preparation see the paired branch and instrumentation in [run.sh](../../diagnosis/pr403/run.sh). Replace the simulator steps with a signed WebDriverAgentRunner test on the device, using port 8286. Start the paired Appium project on localhost port 48761.

In an empty directory under the repository, copy bench.mjs and client.mjs from this folder. Symlink node_modules to the repository installation. Create three local text files with one value each, iPad-mini.id (UDID), app.bid (piano bundle ID) and wda.url (reachable WDA base URL). Keep those files and raw server logs private. Set AGENT_DEVICE_IOS_TEAM_ID and the runner signing variables for your development team. The script defaults to the installed agent package. AGENT_ENTRY selects a local CLI copy if using a custom test host.

```sh
OUT=appium node bench.mjs iPad-mini/appium
OUT=filmA FILM=1 N=1 ONLY=hold,five,swap,swipe node bench.mjs iPad-mini/appium
# Stop the dedicated WDA test and Appium server before starting AgentDeviceRunner.
OUT=agent node bench.mjs iPad-mini/agent
OUT=filmB FILM=1 N=1 ONLY=hold,five,swap,swipe node bench.mjs iPad-mini/agent
cat appium/raw.jsonl agent/raw.jsonl > raw.jsonl
cat appium/setup.jsonl agent/setup.jsonl > setup.jsonl
cat filmA/raw.jsonl filmB/raw.jsonl > film.jsonl
python3 ../score.py .
```

To regenerate the driver proof, place the fresh Appium debug log, instrumented WDA test log and WDA status response in the scratch directory as server.log, wda.log and status.json. Run `python3 ../results/ipad/check.py .` there. Only use logs from those two Appium runs.
