# MultiTouch Playground

Play a chord, move one finger, and see which contacts the app actually receives. Touch Lab is a native piano for iPhone, iPad and Android with a common event log and a repeatable MCP benchmark.

[Physical iPad test](results/ipad/README.md) · [Side-by-side recording](results/ipad/comparison.mp4) · [Paired driver and WDA experiment](diagnosis/paired/README.md) · [Original benchmark](REPORT.md) · [Simulator video](results/demo.mp4) · [Trial data](results/trials.csv)

<img src="results/iPad-Air-11-inch-M3.png" width="400" alt="C, E and G held on iPad"> <img src="results/Pixel6.png" width="260" alt="C, E and G held on Android">

## Play

The keyboard spans C4 through C5, with eight white and five black keys. Slide between notes or hold several at once. Each contact gets a number and color. The dotted XY area accepts touches and displays a miniature map of recent paths across the entire screen. Events shows recent presses, changes of note and releases. Lift all fingers and tap Reset to clear the counter, paths and log.

Both apps synthesize the fundamental and harmonics locally. Notes decay over about six seconds. No network or recorded samples are needed.

## Build the apps

### iOS Simulator

Use macOS, Xcode and the iOS 26.5 runtime. From the repository root, create a disposable iPhone or substitute `iPad-Air-11-inch-M3` for `iPhone-16`.

```sh
id=$(xcrun simctl create TouchLab com.apple.CoreSimulator.SimDeviceType.iPhone-16 com.apple.CoreSimulator.SimRuntime.iOS-26-5)
xcrun simctl bootstatus "$id" -b
bash build.sh "$id"
open -a Simulator --args -CurrentDeviceUDID "$id"
```

The Swift/UIKit build produces Keys.app for Simulator. Physical device signing is outside this setup. When finished, run `xcrun simctl shutdown "$id"` and `xcrun simctl delete "$id"`.

### Android

Install JDK 21, Android SDK Platform 36, Build Tools 36.0.0, platform-tools and zip. Set JAVA_HOME and ANDROID_HOME. Replace YOUR_SERIAL with the target serial.

```sh
bash android/build.sh
adb -s YOUR_SERIAL install -r android/build/keys.apk
adb -s YOUR_SERIAL shell am start -n lab.touch.keys/.Main
```

This Java/View build creates a debuggable APK and generates a local signing key in android/build on first use. Android will reject an update if the installed app uses a different signing key.

## Run the benchmark

Use an Apple Silicon Mac with Node 24, npm 11, Python 3 and the SDKs for your chosen platforms. For Android, add emulator, avdmanager and adb to PATH and install the API 36 Google APIs arm64-v8a image and Pixel 6 device profile.

```sh
npm ci
bash run.sh all
```

Choose `ios` or `android` to run one platform. The default uses released packages. The [paired PR instructions](diagnosis/paired/README.md) build both development revisions. See also the [standalone XCTest investigation](diagnosis/README.md) and [WDA-only experiment](diagnosis/pr403/README.md).

The runner starts a local Appium server, creates disposable targets and cleans them up on exit. It stops on port conflicts. Run one experiment at a time. Results go to a timestamped runs directory. Five repetitions are standard. For a short run without media capture, use `N=1 PHOTO= bash run.sh ios`. Local logs may contain machine paths and are ignored by Git.

## Inspect the evidence

- client.mjs starts both official MCP servers over stdio. bench.mjs reads the target IDs from local .id files and builds gestures from the app's layout.json.
- For iOS, look in Documents under the path returned by `xcrun simctl get_app_container "$id" lab.touch.Keys data`. On Android, run `adb -s YOUR_SERIAL shell run-as lab.touch.keys cat files/events.ndjson`. Creating a file named reset next to the log clears it after all fingers lift.
- Each line records the anonymous contact ID, phase, key, position and active count after processing that contact. The monotonic timestamp t is in seconds from UITouch.timestamp or MotionEvent.eventTime. Coordinates start at the top left in iOS points or Android pixels. Simultaneous events can share timestamps.
- Android also records `receivedMs` from `SystemClock.uptimeMillis()` during app processing. Compare it with `t * 1000` to distinguish event spacing from delivery jitter. A file observer watches for reset requests so the benchmark does not add a recurring timer to Espresso’s UI queue.
- For standalone Espresso experiments, run `ESPRESSO=1 bash android/build.sh` to build the target APK with the INTERNET permission required by the embedded test server. The default build keeps its original permissions. The APK and instrumentation must share a signing key.
- Run `python3 score.py results` to rebuild the original CSV files from [raw.jsonl](results/raw.jsonl). Only positive trial numbers count. See [the report](REPORT.md) for thresholds and limitations.
