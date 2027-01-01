# MultiTouch Playground

Play a chord, move one finger, and see which contacts the app actually receives. Touch Lab is a native piano for iPhone, iPad and Android with a common event log and a repeatable MCP benchmark.

[Brahms video](results/espresso/Hungarian-Dance-5.mp4) · [Espresso timing](#espresso-timing-on-android) · [Physical iPad test](results/ipad/README.md) · [Side-by-side recording](results/ipad/comparison.mp4) · [Paired driver and WDA experiment](diagnosis/paired/README.md) · [Original benchmark](REPORT.md) · [Simulator video](results/demo.mp4) · [Trial data](results/trials.csv)

<img src="results/iPad-Air-11-inch-M3.png" width="400" alt="C, E and G held on iPad"> <img src="results/Pixel6.png" width="260" alt="C, E and G held on Android">

## Play

The keyboard starts at C4–C5. Tap **1 OCT** to switch to **2 OCT** for 25 keys from C4 through C6. On a phone in portrait, the upper register is above the lower register. Wider screens have a continuous keyboard. Tap the range button again to restore the original benchmark layout. Slide between notes or hold several at once. Each contact gets a number and color. The dotted XY area accepts touches and displays a miniature map of recent paths across the entire screen. Events shows recent presses, changes of note and releases. Lift all fingers and tap Reset to clear the counter, paths and log.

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

## Play Sea Glass

[Sea Glass](music/sea-glass.mjs) is an original 12-bar study in 6/8. It uses 44 three-note chords, including F♯ and the top C6. Play it by hand or have [the MCP client](music/play.mjs) play the keys. Each dash in the score extends the previous chord by one eighth note.

Install the app on a dedicated emulator or simulator and start Appium with the appropriate driver. From the project root use Node 24 and a new output directory. The script resets the playground log.

```sh
npm ci
CHECK_KEYS=1 node music/play.mjs emulator-5588 runs-android
CHECK_KEYS=1 node music/play.mjs YOUR_SIMULATOR_UUID runs-ios
```

The default server is http://127.0.0.1:4723. Override APPIUM_URL as needed. For an existing WebDriverAgent on the target simulator, set WDA_URL to its local HTTP address. For Espresso, build Android with ESPRESSO=1, install the matching signed instrumentation, and set DRIVER=Espresso and CUSTOM=1. CUSTOM=1 skips server installation, so use it only with a preinstalled server. RECORD=1 requests a WebM recording from the local Android emulator. The app uses the same local synth for manual and automated playing.

The client reads the chromatic coordinates from layout.json, switches range as needed and sends the whole score in one appium_perform_actions request. CHECK_KEYS=1 also plays each of the 25 keys separately before the piece. The client checks every note and paired release against the score. Run `node --test music/verify.test.mjs` to test the verifier. Each summary.json separates the requested duration, the event timestamps, the time the app received the events and the MCP call. A chord window runs from its first press to its last lift. The rests between these windows should add up to 3,605 ms of the 11,635 ms score. Neither clock measures audio. Driver scheduling affects the tempo. Use one octave for the original gesture benchmarks.

## Play Brahms with four fingers

[Watch the side-by-side performance with sound](results/espresso/Hungarian-Dance-5.mp4) · [Score](music/brahms.mjs)

The first eight bars of Hungarian Dance No. 5 are adapted for 25 keys in A minor. Two players can split the four notes in each chord, with the melody on top. The second pass changes the inner voices. This study rearticulates all four notes together. It simplifies the rhythms and register of the [1911 Augener edition arranged by Moritz Moszkowski](https://imslp.org/wiki/21_Hungarian_Dances_(Piano),_WoO_1_(Brahms,_Johannes)#For_Piano_(Moszkowski)) (scan 10700, printed page 22). The app generates all sound locally.

Use the same setup as Sea Glass. The last argument selects the score. The following command assumes a dedicated Android emulator, a running Appium server on port 48872 with Espresso and matching preinstalled instrumentation.

```sh
DRIVER=Espresso CUSTOM=1 RECORD=1 APPIUM_URL=http://127.0.0.1:48872 \
  node music/play.mjs emulator-5588 runs-brahms brahms
```

Both Android recordings matched all 68 chords, 272 presses and 272 releases in one MCP action call per performance. The requested span was 15.945 s. The app measured 15.944 s before and 15.948 s after the Espresso change below. The video aligns the first audible notes and switches from the left recording to the right at the repeat. The rolls use app receipt times. Both performances cleared 40 ms for overlap and rests. This piece has variable note lengths, so it is a separate test from the fixed cadence below. The Brahms recording was tested on Android only.

## Espresso timing on Android

[Metrics](results/espresso/metrics.csv) · [Runs](results/espresso/summary.csv) · [Intervals](results/espresso/intervals.csv)

One Pixel 6 emulator running Android 16 received 101 alternating C–E–G and C–F–G chords per run. Appium MCP 3.27.1 sent three fixed W3C touch sources in one call with a 70 ms hold and a 55 ms rest. Four runs per build produced 404 chords and 400 onset intervals. The first run was recorded. Setup time is excluded.

| Measurement | [Espresso fdb7fcc](https://github.com/appium/appium-espresso-driver/commit/fdb7fcce9e8a199918e1ad2b043006e067680b6d) | Local revision |
| --- | ---: | ---: |
| MotionEvent intervals within 125 ± 5 ms | 394/400 | 398/400 |
| App receipt intervals within 125 ± 5 ms | 379/400 | 396/400 |
| Minimum three-finger overlap at receipt | 28 ms | 46 ms |
| Minimum rest at receipt | 50 ms | 48 ms |
| Chords with less than 40 ms overlap | 6/404 | 0/404 |
| Rests shorter than 40 ms | 0/400 | 0/400 |

Overlap starts when the last finger arrives and ends at the first lift. Rest starts at the last lift and ends at the next press. The earlier build allowed a lift 20 ms after synchronous press injection completed. The local revision waits at least 40 ms after each group returns and skips a redundant idle check for a zero-duration move with no fingers down. The intermediate `floor` rows apply only the 40 ms wait. The baseline is from a previous emulator session with the same app APK. These observations depend on host load and do not guarantee a timing bound on other devices.

The test sets and reads back four zero timeouts via Appium settings. Espresso does not implement those UiAutomator2 settings and still synchronizes with the UI.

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
- Both apps record `receivedMs` during app processing using Android uptime or iOS system uptime. Compare it with `t * 1000` to distinguish event spacing from delivery jitter. A file observer watches for reset requests so the benchmark does not add a recurring timer to Espresso’s UI queue.
- For standalone Espresso experiments, run `ESPRESSO=1 bash android/build.sh` to build the target APK with the INTERNET permission required by the embedded test server. The default build keeps its original permissions. The APK and instrumentation must share a signing key.
- Run `python3 score.py results` to rebuild the original CSV files from [raw.jsonl](results/raw.jsonl). Only positive trial numbers count. See [the report](REPORT.md) for thresholds and limitations.
