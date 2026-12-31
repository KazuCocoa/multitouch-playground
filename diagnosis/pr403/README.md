# W3C Actions 開発版での再検証

**PR #403 の先端と、同期用の pause を削除させない入力を組み合わせると、押し替えは10/10成功しました。** 公開版の通常の XCTest パスを対象にした[前回の調査](../README.md)とは、WDA 内部の経路が異なります。

## どの実装を使ったか

[PR #403](https://github.com/appium/appium-ios/pull/403) の [49cd08a](https://github.com/appium/appium-ios/commit/49cd08a9d635feca269fbfb0c10232080226cf2f) をソースからビルドしました。#390〜#398、#402、#403 の開発系列で、各 PR は確認時点で未マージです。ペン機能が今回の効果を生んだわけではありません。共有 tick、[Recap](https://github.com/appium/appium-ios/pull/396)、[指 ID](https://github.com/appium/appium-ios/pull/397) を含む先端全体で試しており、最初に成功するコミットは未特定です。

開発版の /status も 17.8.0 を返します。npm の 17.8.0 と同一視しないでください。Appium MCP 3.27.1、Appium 4.2.0、XCUITest Driver 13.17.9、iPad Air M3 Simulator、iPadOS 26.5、同じピアノと採点基準です。WDA の dispatchTouchRecord に経路出力用の NSLog だけを追加しました。ドライバーは無変更です。

## 結果

|ビルド|同期用 pause|初期順|経路|成功|データ|
|---|---|---|---|---:|---|
|#403|duration 0|ドソミ|通常|0/5|[run1](run1/trials.csv)|
|#403|duration 0|ドミソ|通常|0/5|[run0](run0/trials.csv)|
|#403|duration 省略|ドソミ|Recap|5/5|[keep1](keep1/trials.csv)|
|#403|duration 省略|ドミソ|Recap|5/5|[keep0](keep0/trials.csv)|
|公開版 17.8.1|duration 省略|ドミソ|通常|0/5|[再試験](repeat/trials.csv)|

各セットの最初にドミソのタップを1回実行し、採点から除外しました。[開発版の経路ログ](routes.txt) は表の順に各6行で、paths=3 がタップ、paths=4 が押し替えです。各 raw.jsonl の calls と events に実際の MCP 入力と UITouch を残しています。公開版の[最初の対照試験](release/trials.csv)は最後の1回で socket hang up が発生し、アプリには5試行とも余分な接触が残りました。再起動後のセットを表に載せています。

## なぜ変わるか

XCUITest Driver 13.17.9 の lib/commands/helpers/actions.ts にある performActionsViaWDA は、type が pause かつ duration が厳密に 0 の項目を各入力源から削除します。各指で消える位置が違うので、[共有 tick](https://github.com/appium/appium-ios/pull/391) の対応が崩れます。元の指定ではファが 0 ms 時点で接触し、ミの離鍵が約500 ms にずれました。

`{type:"pause"}` ならドライバーを通過し、WDA は省略された時間を0として扱います。待機時間を足さずに tick を維持でき、今回の入力は [Recap の対象](https://github.com/appium/appium-ios/blob/49cd08a9d635feca269fbfb0c10232080226cf2f/packages/webdriveragent/docs/w3c-actions.md) になりました。ドミソ順の5回でド・ソの保持中央値894.47 ms、ミ・ファの保持中央値396.51 ms、空白101.68 ms。全試行で余分な接触はありませんでした。通常の XCTest パスの問題自体は残っています。

## 再実行

リポジトリ直下で npm ci を実行後、GitHub CLI が利用可能な状態で `bash diagnosis/pr403/run.sh` を実行します。開発版の4セットを専用端末で実行します。通常の run.sh は従来どおり公開版のドライバーを使います。iOS 押し替えの標準入力は duration 省略に修正しました。初回入力の再現には `MT_EXPLICIT_ZERO=1 MT_ORIGINAL=1` を指定します。Android は変更していません。
