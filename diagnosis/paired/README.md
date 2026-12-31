# Preserving explicit zero pauses with both development builds

**All 10 note changes passed with the original explicit zero pauses.** The released driver passed 0 of 10 with the same WDA development build and identical inputs. The earlier workaround of omitting the duration was unnecessary with this driver.

## Tested combination

- XCUITest Driver [#3249 at 9617e93](https://github.com/appium/appium-xcuitest-driver/commit/9617e939524e63a92e27aed90886c01ca4c9bb49) directly builds on [#3248 at 0efea5f](https://github.com/appium/appium-xcuitest-driver/commit/0efea5f8412e1b65609c105ce7b85be8cdfa6a40). The latter preserves zero pauses when WDA advertises shared ticks. We used native touch sources with the default settings. Mouse and pen were outside this test.
- WDA [#403 at 49cd08a](https://github.com/appium/appium-ios/commit/49cd08a9d635feca269fbfb0c10232080226cf2f) includes the shared tick and Recap work. The only WDA instrumentation was a log at the playback decision. The driver source was unchanged. The builds report 13.17.6 and 17.8.0 respectively, so use commit IDs to identify them.
- Appium MCP 3.27.1, Appium 4.2.0, iPad Air M3 Simulator, iPadOS 26.5, Xcode 27.3. The local Appium project loaded the compiled PR driver. The session connected to the separately built WDA via webDriverAgentUrl. Its status reported `supportsW3CActionTicks: true`.

## Measurements

Each trial sent one appium_perform_actions request. Hold C and G for 900 ms, release E at 400 ms, wait 100 ms and hold F for 400 ms. Each order started with one excluded tap. Timing columns are medians in milliseconds.

|Initial source order|Passes|C and G|E and F|Gap|MCP round trip|
|---|---:|---:|---:|---:|---:|
|[C G E](order1/trials.csv)|5/5|896.42|397.29|101.83|1307.16|
|[C E G](order0/trials.csv)|5/5|897.28|397.36|102.14|1281.51|

The app observed four contacts and a peak of three in every change. C and G stayed on their original keys with stable IDs. The [driver output](ticks.jsonl) matched each MCP input, including all 12 explicit zero pauses across four sources with nine ticks each. The [WDA log](routes.txt) confirmed Recap every time. The [previous control](../pr403/README.md) used the same two input orders with Driver 13.17.9. Its preprocessing removed zero pauses and WDA used ordinary playback.

This establishes the result for these two revisions on Simulator. The first WDA revision supporting this gesture remains unknown. See also the [physical iPad results](../../results/ipad/README.md).

## Reproduce

Run from the repository root. The first three commands only need Python 3 and use the saved evidence. The final two require the iOS setup in the root README, Git and the authenticated GitHub CLI.

```sh
python3 diagnosis/paired/check.py
python3 score.py diagnosis/paired/order1
python3 score.py diagnosis/paired/order0
npm ci
bash diagnosis/pr403/run.sh paired
```

The paired mode builds the pinned sources, creates an isolated Appium project and a disposable iPad, and sends explicit zero pauses in both orders. It extracts the driver actions and playback choices from local debug logs. The checker also compares saved inputs with the original driver control when both datasets are present. The default root runner still uses published packages.
