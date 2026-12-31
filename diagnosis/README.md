# ドとソを押したままミをファへ替える実験

**追試**　[PR #403 の開発版と同期 tick を維持する入力で10/10成功](pr403/README.md)。以下は公開版の調査です。

**余分なファの接触は、WDA をリンクしていない XCTest でも発生しました。** WDA が変換した時点のパスは意図どおりです。指と位置の対応が崩れる現象は入力順の変更で改善しました。ファの余分な接触は未解消です。

## バージョン確認

前回の appium-xcuitest-driver 13.17.9 は WDA 17.8.0 を指定しています。追加試験では npm 最新の 17.8.1 を別途ビルドし、/status の build.version でも確認しました。[17.8.1 の変更](https://github.com/appium/appium-ios/pull/401)は終了済みアプリの後処理です。両版とも [#330](https://github.com/appium/appium-ios/pull/330) と [#360](https://github.com/appium/appium-ios/pull/360) の W3C 修正を含みます。

2026-12-31 に 17.8.0、17.8.1、[上流の FBW3CActionsSynthesizer.m](https://github.com/appium/appium-ios/blob/main/packages/webdriveragent/WebDriverAgentLib/Utilities/FBW3CActionsSynthesizer.m) を照合しました。Git blob はすべて `2f73a780a2df2d042f6008d7bd59642576a76585`。重なりのある2接触での類似現象は [PR #360 のコメント](https://github.com/appium/appium-ios/pull/360#issuecomment-8133404667) にも報告されています。

## 切り分け

iPad Air M3、iPadOS 26.5、Xcode 27.3。Appium MCP 3.27.1 の appium_perform_actions から WDA 17.8.1 に送り、FBXCTestDaemonsProxy で eventSynthesizer 呼び出し直前の XCSynthesizedEventRecord を記録しました。WDA への追加は観測コードと別のテストメソッドのみ。変換処理には変更を加えていません。

|初期パスの順|座標 pt|押す ms|離す ms|
|---|---|---:|---:|
|ド|86, 1017|0|900|
|ソ|456, 1017|0|900|
|ミ|271, 1017|0|400|
|ファ|363, 1017|500|900|

同じ4本を Objective-C から直接組み立て、XCUIDevice.eventSynthesizer に渡しました。各パスのイベント種別・時刻・座標と displayID・画面方向が、WDA 経由の5回と独立した XCTest の5回で一致しました。[WDA の記録](results/wdadiag.jsonl)は先頭にウォームアップを含みます。[独立したテスト](Direct.m)は standalone.sh が専用プロジェクトに展開し、WDA のヘッダー・ライブラリを使用しません。[リンク先一覧](results/linked.txt)も確認できます。

|経路|完全成功|実際の接触数|
|---|---:|---:|
|MCP → WDA 17.8.1|0/5|毎回5|
|WDA のテストターゲット内で XCTest を直接呼び出し|0/5|毎回5|
|独立 XCTest、iPadOS 26.5|0/5|毎回5|
|独立 XCTest、iPhone 16、iOS 27.3|0/5|毎回5|
|MCP → WDA、初期順をド・ミ・ソに修正|0/5|毎回5|
|同じ修正と UIScene 対応後の最終試験、iPad|0/5|毎回5|

[試行別 CSV](results/comparison.csv) はアプリの UITouch を指 ID ごとに集計しています。swapOK は指定位置での静止、鍵の組み合わせ、4接触、押下と離鍵の時刻（±60 ms）を確認する診断用の列です。比較実験本体の score.py は変更していません。UITouch.timestamp の同時刻表示は物理的な同時性を保証しません。

## 何が改善したか

最初の入力順では、ソで始まった ID 3 が約417 ms でミの位置で終了し、他の指も鍵を移動しました。iOS の押し替えだけ初期3本の順をド・ミ・ソにし、遅れて押すファを末尾にしました。座標、時刻、ポインター ID は同じです。変更後の iPad 試験では2セットとも5/5で外側の ID と位置が保たれました。全ジェスチャーで通用する規則かは未検証です。

|最終試験の1回目|アプリが受け取ったイベント|
|---:|---|
|0 ms|ド #1、ミ #2、ソ #3 が開始|
|416 ms|ミ #2 が終了。ファ #4 が開始し同じ時刻に終了|
|517 ms|ファ #5 が開始|
|933 ms|ド #1、ファ #5、ソ #3 が終了|

ファ #4 に対応するイベントは XCTest に渡した記録にはありません。アプリ側で短い接触を除外すると本物の入力も消し得るため、除外していません。

- 4本同時開始・同時終了は正常。ミを含めずド・ソの保持中にファだけを追加しても、ファの余分な接触が出ました。
- 順序変更、静止点追加、deviceID の設定、終了時刻の分散でも完全成功せず。間隔をゼロにする対照ではファが早く始まりました。
- ミとファを1本のパスへまとめる4案では、間の離鍵が失われて3接触になりました。初回は1件タイムアウトしたため [ログ](results/first-variants-timeout.ndjson) を分離し、完走した再試験を more として集計しました。
- iOS 27.3 では初回起動時に UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption で停止したため、アプリのウィンドウ作成を UIScene に移し、起動と再測定を確認しました。

今回切り分けられた範囲は XCTest のイベント合成から Simulator 上の UIKit への配信までです。Apple 内部のどの処理か、実機でも同じかは未確認です。今回試した範囲で WDA に適用できる完全な回避策は見つかりませんでした。

## 再検証

リポジトリ直下で `python3 diagnosis/verify.py` を実行すると保存済みデータから比較表を再作成できます。jsonl の paths はイベント種別（1 開始、2 移動、3 終了）、秒、x、y の順です。ndjson はアプリのイベントで、MCP 経由の分は *mcp.jsonl の events に含まれます。

新規チェックアウトで `npm ci` 後に `bash diagnosis/reproduce.sh` を実行すると、iPadOS 26.5 の新規端末で直接試験・変形例・WDA の観測・入力順の比較を実行します。環境は親 README と同じです。初回の iOS 入力順は `MT_ORIGINAL=1` で指定できます。iPhone 27.3 は別試験で、対象の専用端末にアプリをインストール後 `bash diagnosis/standalone.sh "$id" postScene27` を使います。非公開 XCTest API は診断用テスト内だけで使用しています。
