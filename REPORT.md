# MultiTouch Playground benchmark

Both tools played chords of three to five notes on all three devices. Agent-device needed fewer bytes to express a chord. Appium sent three fingers along independent paths in a single call. Changing E to F while holding C and G exposed a difference between the released iOS and Android backends.

These tables preserve the original runs. See the [independent XCTest tests](diagnosis/README.md), [WDA development build](diagnosis/pr403/README.md) and [paired driver and WDA tests](diagnosis/paired/README.md) for follow-up work. To reproduce the original iOS source order and explicit zero pauses, run `MT_EXPLICIT_ZERO=1 MT_ORIGINAL=1 bash run.sh ios`.

## What reached the app

- **iOS note change.** Appium reported success, but none of ten trials passed. On the first iPad trial, IDs 1, 2 and 3 started on C, E and G. At approximately 417 ms, ID 3 ended on E. ID 4 began and ended on F at that same timestamp. ID 5 began on F around 517 ms. The contact starting on C also moved. Peak concurrency was three, yet five contacts appeared where four were expected. The [first attempt](results/initial-swap.jsonl) reused one pointer for E and F. The benchmark gave them separate sources. A preliminary test with stationary moves also reproduced the issue.
- **Android note change.** All five Appium trials passed. Median contact duration was 926.5 ms for C and G and 407.5 ms for E and F. The median gap was 103 ms. The same C and G contacts spanned the change.
- **Agent-device alternatives.** Two chord taps lifted C and G between calls, producing six contacts. Three sequential pans peaked at one finger. The API could not express these tasks directly. The tables label the alternatives separately.
- **Concurrent activity.** The [first Android Appium run](results/parallel/summary.csv) overlapped with iOS testing and passed 13 of 30 trials. Median four-note onset spread was 49 ms and median swipe duration was 767 ms. The Android tables use a repeat after iOS operations finished. Load and caching were not isolated. Some iOS measurements overlapped with other activity, so small timing differences are inconclusive.

## Five trials per task

Pass counts are shown separately. Paired values read **Appium / agent-device**. Peak is the highest simultaneous contact count. Other measurements are rounded medians across all five attempts, including failures. Hold is the median across contacts within each trial. For E → F, the table uses contacts starting on C and G. A contact can outlive its stay on a key.


### iPad Air 11″ M3

|Task|Appium passes|Agent passes|Peak|Onset spread ms|Hold ms|Call ms|Input B|Reply B|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|C E G 100 ms|5/5|5/5|3 / 3|0 / 0|117 / 117|508 / 384|805 / 143|41 / 15|
|C E G 800 ms|5/5|5/5|3 / 3|0 / 0|800 / 800|1098 / 1066|805 / 143|41 / 15|
|C E G B 500 ms|5/5|5/5|4 / 4|0 / 0|500 / 500|830 / 762|1054 / 162|41 / 15|
|C E G B C5 500 ms|5/5|5/5|5 / 5|0 / 0|500 / 500|853 / 770|1303 / 181|41 / 15|
|E → F|0/5|Alt. 0/5|3 / 3|0 / 0|675 / 417|1332 / 1471|1670 / 286|41 / 30|
|Three-finger swipe|5/5|Alt. 0/5|3 / 1|0 / 1514|500 / 500|857 / 2273|930 / 398|41 / 92|

### iPhone 16

|Task|Appium passes|Agent passes|Peak|Onset spread ms|Hold ms|Call ms|Input B|Reply B|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|C E G 100 ms|5/5|5/5|3 / 3|0 / 0|117 / 116|487 / 392|802 / 140|41 / 15|
|C E G 800 ms|5/5|5/5|3 / 3|0 / 0|800 / 800|1106 / 1078|802 / 140|41 / 15|
|C E G B 500 ms|5/5|5/5|4 / 4|0 / 0|500 / 500|819 / 774|1050 / 158|41 / 15|
|C E G B C5 500 ms|5/5|5/5|5 / 5|0 / 0|500 / 500|860 / 773|1298 / 176|41 / 15|
|E → F|0/5|Alt. 0/5|3 / 3|0 / 0|675 / 416|1323 / 1475|1666 / 280|41 / 30|
|Three-finger swipe|5/5|Alt. 0/5|3 / 1|0 / 1552|499 / 500|840 / 2308|927 / 395|41 / 89|

### Pixel 6

|Task|Appium passes|Agent passes|Peak|Onset spread ms|Hold ms|Call ms|Input B|Reply B|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|C E G 100 ms|5/5|5/5|3 / 3|23 / 16|110 / 100|160 / 149|806 / 144|41 / 15|
|C E G 800 ms|5/5|5/5|3 / 3|19 / 16|815 / 800|863 / 855|806 / 144|41 / 15|
|C E G B 500 ms|5/5|5/5|4 / 4|22 / 24|514 / 500|558 / 564|1055 / 163|41 / 15|
|C E G B C5 500 ms|5/5|5/5|5 / 5|18 / 32|514 / 500|563 / 568|1304 / 182|41 / 15|
|E → F|5/5|Alt. 0/5|3 / 3|22 / 16|926 / 400|967 / 1012|1671 / 288|41 / 30|
|Three-finger swipe|5/5|Alt. 0/5|3 / 1|21 / 1131|485 / 500|532 / 1713|935 / 399|41 / 93|

### Setup times

|Device|MCP|Connect ms|Create session or open ms|
|---|---|---:|---:|
|iPad Air 11″ M3|appium|529|4528|
|iPad Air 11″ M3|agent|99|14111|
|iPhone 16|agent|51|14738|
|iPhone 16|appium|691|23503|
|Pixel 6|appium|697|4481|
|Pixel 6|agent|64|4770|

## Protocol

A Node client sent fixed inputs through the official MCP servers over stdio using @modelcontextprotocol/sdk 1.32.3. No model selected tools, generated gestures or retried calls. CLI tools handled setup, evidence collection, capture and cleanup. All benchmark gestures went through MCP.

- Appium MCP 3.27.1 used appium_session_management and appium_perform_actions. The W3C sources specified positions, presses, pauses, motion and releases. Appium 4.2.0 ran XCUITest Driver 13.17.9 with WebDriverAgent 17.8.0 on iOS and UiAutomator2 Driver 10.13.4 with server 11.10.10 on Android.
- Agent-device 0.22.21 used open, gesture and close. AgentDeviceRunner logged agent-device-gesture-plan on iOS. On Android, ADB showed com.callstack.agentdevice.snapshothelper running. The [installed schema](results/gesture-schema.json) allows two to five tap points with one holdMs value, one or two pan pointers and one contact for path.
- Xcode 27.3, iOS and iPadOS 26.5, and Pixel 6 AVD API 36 Google APIs arm64. Portrait orientation. Both tools used identical targets on each device. Each session began with one 100 ms warm-up chord followed by five rounds of six tasks. Appium ran first on iPad and Android, second on iPhone. Each trial started after the app acknowledged a reset with all contacts released.

## Pass criteria

The scorer evaluates app events independently of tool errors. Equal timestamps only show that the OS reported the same time. These tests do not measure acoustic latency or physical simultaneity.

1. Starting notes, contact count and peak concurrency must match. Initial onset spread must be at most 35 ms. Every ID must begin, optionally move, then end. Cancellation fails. The final active count must be zero.
2. The initial position must be within five coordinate units of the target. Stationary contacts must remain within that radius and on the same key. Each duration must be within 60 ms of its target.
3. Hold C and G for 900 ms with stable IDs. Lift E at 400 ms, wait 100 ±60 ms, then hold F for 400 ms. Appium aligns four sources on shared ticks. The agent-device alternative sends two 400 ms chords with a 100 ms wait.
4. Swipe upward from C, E and G by 18% of screen height over 500 ms. Each finger must move, with at most ten units of horizontal drift and endpoint error. The alternative sends the same three pans sequentially.

## Measurement boundaries

Call time sums MCP callTool round trips and adds the requested 100 ms wait for the two-chord alternative. Direct tasks use one call. The two alternatives use two and three calls. Input counts UTF-8 bytes of the JSON name and arguments. Reply counts text content bytes. JSON-RPC framing and tokens are excluded.

Setup separates MCP connection and session creation or open, measured once per session. Server startup, prior installation, between-trial waits, log reads and capture are excluded. Cache and runner reuse varied. These small virtual-device samples do not establish performance on hardware or other releases. The silent [iPad video](results/demo.mp4) includes the original failed change.

[Summary](results/summary.csv) · [Trials](results/trials.csv) · [Raw events](results/raw.jsonl) · [Setup](results/setup.jsonl). Trial zero marks warm-up or capture.
