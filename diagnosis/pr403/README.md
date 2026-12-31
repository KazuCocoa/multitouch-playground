# WDA development build with the released driver

The WDA development stack passed all ten note changes when the input preserved every synchronization slot. The [paired PR experiment](../paired/README.md) repeats this with explicit zero pauses. The [earlier XCTest investigation](../README.md) used the ordinary playback route.

## Revisions and scope

We built [PR #403 at 49cd08a](https://github.com/appium/appium-ios/commit/49cd08a9d635feca269fbfb0c10232080226cf2f) from source. It includes work from #390–398, #402 and #403. This tests the stack as a whole, including shared ticks, [Recap](https://github.com/appium/appium-ios/pull/396) and [contact IDs](https://github.com/appium/appium-ios/pull/397). We used touch input throughout and did not isolate the first working commit.

The development build reports 17.8.0 in /status, the same version string as a different published package. We used Appium MCP 3.27.1, Appium 4.2.0, XCUITest Driver 13.17.9, an iPad Air M3 Simulator running iPadOS 26.5 and the original piano scorer. We added a single NSLog at dispatchTouchRecord to report the chosen route. The driver was unchanged.

|WDA|Synchronization pause|Initial order|Route|Passes|Evidence|
|---|---|---|---|---|---|
|#403|Explicit 0 ms|C G E|Ordinary|0/5|[run1](run1/trials.csv)|
|#403|Explicit 0 ms|C E G|Ordinary|0/5|[run0](run0/trials.csv)|
|#403|Duration omitted|C G E|Recap|5/5|[keep1](keep1/trials.csv)|
|#403|Duration omitted|C E G|Recap|5/5|[keep0](keep0/trials.csv)|
|Published 17.8.1|Duration omitted|C E G|Ordinary|0/5|[Repeat](repeat/trials.csv)|

The [route log](routes.txt) follows the first four rows in order. Each group starts with an excluded three-note warm-up, followed by five four-path changes. Each raw.jsonl contains the MCP input and UITouch events. The [first control](release/trials.csv) recorded an extra contact on every attempt and a socket hang-up on the last call. The table uses the repeat after restarting WDA.

## Why the pause matters

In Driver 13.17.9, performActionsViaWDA in lib/commands/helpers/actions.ts removes every pause with an explicit zero duration independently per source. Different items then align on the [shared tick clock](https://github.com/appium/appium-ios/pull/391). F appeared at 0 ms and E lifted around 500 ms.

The released driver passes `{"type":"pause"}` through. WDA interprets the missing duration as zero, preserving tick positions without extra waiting. The input then qualified for [Recap](https://github.com/appium/appium-ios/blob/49cd08a9d635feca269fbfb0c10232080226cf2f/packages/webdriveragent/docs/w3c-actions.md). For C E G, the median outer hold was 894.47 ms, the inner hold 396.51 ms and the gap 101.68 ms. No extra contacts appeared. The ordinary XCTest path still exhibited the issue.

## Reproduce

From the repository root, run `npm ci`, authenticate the GitHub CLI and run `bash diagnosis/pr403/run.sh`. This runs the first four rows on a disposable device. The root run.sh uses released packages. The default iOS benchmark omits the synchronization duration for compatibility. Set `MT_EXPLICIT_ZERO=1 MT_ORIGINAL=1` to reproduce the first input. Android is unchanged.
