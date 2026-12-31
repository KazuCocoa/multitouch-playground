# MultiTouch Playground

[W3C Actions 開発版での押し替え成功と再現手順](diagnosis/pr403/README.md)

[押し替えの追加調査と再検証](diagnosis/README.md)

**Touch Lab** は iPhone、iPad、Android で和音を弾きながら、どの指がどの鍵に触れたかを調べる小さな実験アプリです。Swift / UIKit と Java / Android View の2実装が同じ形式で接触を記録します。

[測定結果](REPORT.md) · [試行別 CSV](results/trials.csv) · [入力とイベント](results/raw.jsonl) · [iPad の実行動画](results/demo.mp4)

<img src="results/iPad-Air-11-inch-M3.png" width="400" alt="iPad のドミソ"> <img src="results/Pixel6.png" width="260" alt="Android のドミソ">

## 弾き方

白鍵8、黒鍵5の C4〜C5。鍵の上を滑らせると音が切り替わります。色と数字は指ごとの ID です。上のドット領域でも指を動かせます。XY は画面全体を縮小した軌跡、EVENTS は開始・鍵の切替・終了などの直近の履歴です。指を離して Reset を押すと軌跡・カウンター・ログを消去します。音は端末内で基音と倍音を合成し、鍵ごとに約6秒で減衰します。音源ファイルやネット接続は不要です。

### iOS Simulator

macOS、Xcode、iOS 26.5 ランタイムを使います。以下は自分で試すための新規 iPhone です。iPad は機種部分を iPad-Air-11-inch-M3 に変更します。

```sh
id=$(xcrun simctl create TouchLab com.apple.CoreSimulator.SimDeviceType.iPhone-16 com.apple.CoreSimulator.SimRuntime.iOS-26-5)
xcrun simctl bootstatus "$id" -b
bash build.sh "$id"
open -a Simulator --args -CurrentDeviceUDID "$id"
# 使用後
xcrun simctl shutdown "$id"
xcrun simctl delete "$id"
```

ビルド先は Keys.app です。実機用の署名や配布設定は含みません。

### Android

JDK 21、Android SDK Platform 36、Build Tools 36.0.0、platform-tools、zip が必要です。JAVA_HOME と ANDROID_HOME を設定してください。

```sh
bash android/build.sh
adb -s YOUR_SERIAL install -r android/build/keys.apk
adb -s YOUR_SERIAL shell am start -n lab.touch.keys/.Main
```

検証用の debuggable APK です。署名用のローカル鍵は初回ビルド時に android/build 内で生成します。異なる鍵でインストール済みの同名アプリには上書きできません。

## ベンチマークの再実行

Apple Silicon の Mac でリポジトリ直下から実行します。Node 24、npm 11、Python 3、上記の SDK を使用。Android には emulator、avdmanager、adb を PATH に追加し、API 36 Google APIs arm64-v8a のイメージと Pixel 6 プロファイルを用意します。個別実行の場合は対象の SDK のみ必要です。

```sh
npm ci
bash run.sh all     # ios または android も指定可能
```

run.sh は専用端末とローカル Appium を起動し、終了時に破棄します。ポート競合時は停止します。並列に複数起動しないでください。結果は runs-日時 に保存します。標準は各5回で、短縮例は `N=1 PHOTO= bash run.sh ios`。端末の初期化、ビルド、MCP 初期化、写真・動画撮影は操作時間の集計から外しています。生の実行ログにはローカルパス等が含まれるため Git 管理対象外です。

- client.mjs が公式 stdio サーバーを子プロセスとして起動します。bench.mjs は専用端末 ID を *.id から読み、アプリの layout.json に合わせて MCP 入力を組み立てます。
- iOS は `xcrun simctl get_app_container "$id" lab.touch.Keys data` 配下の Documents、Android は `adb -s YOUR_SERIAL shell run-as lab.touch.keys cat files/events.ndjson` で記録を読めます。同じ場所に reset ファイルを置くと全指の離鍵後に消去されます。
- 各行の id はリセット後の接触順、t は UITouch.timestamp または MotionEvent.eventTime を秒に直した単調時刻です。座標の原点は左上で iOS は pt、Android は px。active はその行を処理した直後の指の数です。同時接触でも配列内では順番に処理します。
- 再集計だけなら `python3 score.py results`。元の測定環境・条件・判定基準は [REPORT.md](REPORT.md) にあります。数値は raw.jsonl の i が正の試行から再構成できます。
