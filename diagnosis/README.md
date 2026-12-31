# Isolating a dropped note change on iOS

The released WDA and an independent XCTest target both delivered an extra contact on F. The [WDA development experiment](pr403/README.md) and [paired driver experiment](paired/README.md) test a different playback route. This page documents the original diagnosis.

## Versions

XCUITest Driver 13.17.9 pinned WDA 17.8.0. We built 17.8.1 separately and confirmed build.version through /status. [The 17.8.1 change](https://github.com/appium/appium-ios/pull/401) cleans up terminated apps. Both versions include [#330](https://github.com/appium/appium-ios/pull/330) and [#360](https://github.com/appium/appium-ios/pull/360).

On 2026-12-31, FBW3CActionsSynthesizer.m in both packages and [upstream main](https://github.com/appium/appium-ios/blob/main/packages/webdriveragent/WebDriverAgentLib/Utilities/FBW3CActionsSynthesizer.m) had Git blob ID `2f73a780a2df2d042f6008d7bd59642576a76585`. A [comment on #360](https://github.com/appium/appium-ios/pull/360#issuecomment-8133404667) describes a similar duplicate with two overlapping touches. The unmerged W3C development stack was outside this comparison.

## Boundary test

On iPad Air M3 with iPadOS 26.5 and Xcode 27.3, Appium MCP 3.27.1 sent appium_perform_actions to WDA 17.8.1. We logged XCSynthesizedEventRecord in FBXCTestDaemonsProxy immediately before dispatch. Only instrumentation and a separate test method were added to the WDA checkout.

|Source order|Position in points|Down ms|Up ms|
|---|---|---:|---:|
|C|86, 1017|0|900|
|G|456, 1017|0|900|
|E|271, 1017|0|400|
|F|363, 1017|500|900|

We built these four paths directly in Objective-C and sent them to XCUIDevice.eventSynthesizer. Event types, offsets, coordinates, display ID and orientation matched the [WDA records](results/wdadiag.jsonl) in all five trials after warm-up. standalone.sh generates an [independent XCTest target](Direct.m) without WDA headers or libraries. See the [linked libraries](results/linked.txt).

|Route|Passes|Contacts per trial|
|---|---:|---:|
|MCP and WDA 17.8.1|0/5|5|
|Direct XCTest inside the WDA test target|0/5|5|
|Standalone XCTest, iPadOS 26.5|0/5|5|
|Standalone XCTest, iPhone 16, iOS 27.3|0/5|5|
|MCP and WDA with initial order C E G|0/5|5|
|Same order after UIScene adoption on iPad|0/5|5|

The [comparison CSV](results/comparison.csv) groups UITouch events by contact ID. Its diagnostic swapOK requires four stationary contacts, the expected notes, and down and up times within 60 ms. The main benchmark retains its own score.py criteria.

## Why source order matters

With C G E as the initial source order, ID 3 started on G and ended on E around 417 ms. Other contacts also moved. Ordering the initial iOS sources C E G and keeping F last preserved both outer IDs and positions in two sets of five iPad trials. Coordinates, timings and source IDs stayed unchanged. This observation may depend on the layout.

|Time in the first final trial|App event|
|---:|---|
|0 ms|C #1, E #2 and G #3 begin|
|416 ms|E #2 ends. F #4 begins and ends at that timestamp.|
|517 ms|F #5 begins|
|933 ms|C #1, F #5 and G #3 end|

No corresponding F #4 event existed in the dispatched record. Filtering short taps in the app could hide valid input, so the log retains every contact.

- Four simultaneous presses and releases worked. Adding F during a C and G hold reproduced the duplicate even without E.
- Reordering paths, adding stationary samples, setting device IDs and staggering the releases did not fully resolve it. With a zero gap, F appeared early.
- Four attempts to combine E and F into one path lost the intermediate lift, yielding three contacts. One initial [variant run](results/first-variants-timeout.ndjson) timed out. The completed repeat is labeled more.
- The first iOS 27.3 launch stopped in UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption. Moving window setup to UIScene allowed the app and tests to run.

These experiments isolate the duplicate to the path between ordinary XCTest synthesis and UIKit delivery on Simulator. The precise Apple-internal cause and behavior on physical hardware remain unknown.

## Reproduce

Run `python3 diagnosis/verify.py` from the repository root to compare the saved records. The paths arrays store event type (1 down, 2 move, 3 up), seconds, x and y. The ndjson files contain app events. MCP runs store them under events in the corresponding mcp.jsonl files.

For a fresh iPadOS 26.5 experiment, run `npm ci` then `bash diagnosis/reproduce.sh`. The script runs standalone tests, variants, instrumented WDA and both source orders. Set MT_ORIGINAL=1 and MT_EXPLICIT_ZERO=1 to recover the initial benchmark input. The iPhone 27.3 control is separate. After installing the app on a dedicated target, run `bash diagnosis/standalone.sh "$id" postScene27`. Private XCTest calls are confined to diagnostics.
