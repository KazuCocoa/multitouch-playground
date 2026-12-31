#!/bin/bash
# Launch only new, disposable targets. Run from the repository root.
set -euo pipefail
mode=${1:-all}
case "$mode" in ios|android|all) ;; *) echo 'Use ios, android or all'; exit 2;; esac
export OUT="runs-$(date +%Y%m%d-%H%M%S)"
mkdir "$OUT"
export PHOTO=${PHOTO-1}
export ANDROID_AVD_HOME="$PWD/$OUT/avds"
server='' emulator_pid='' pad='' phone=''
cleanup(){
 set +e
 if [[ -n "$server" ]];then kill "$server";wait "$server";fi
 for id in "$pad" "$phone";do
  if [[ -n "$id" ]];then xcrun simctl shutdown "$id";xcrun simctl delete "$id";fi
 done
 if [[ -n "$emulator_pid" ]];then
  kill "$emulator_pid";wait "$emulator_pid"
  avdmanager delete avd -n MtKeys
 fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM
node - <<'JS'
const net=require('net')
for(const port of [48761,8276,8277,9276,9277,8289,48639,48640,5588,5589]){
 const s=net.createServer()
 s.on('error',()=>{console.error('Port unavailable',port);process.exitCode=1})
 s.listen(port,'127.0.0.1',()=>s.close())
}
JS
node_modules/.bin/appium server --address 127.0.0.1 --port 48761 >"$OUT/server.log" 2>&1 &
server=$!
for ((i=0;i<60;i++)); do
 kill -0 "$server"
 if curl -sf http://127.0.0.1:48761/status >/dev/null;then break;fi
 sleep 1
done
curl -sf http://127.0.0.1:48761/status >/dev/null
if [[ "$mode" != android ]];then
 create(){
  xcrun simctl create "MT-$1" "com.apple.CoreSimulator.SimDeviceType.$1" com.apple.CoreSimulator.SimRuntime.iOS-26-5
 }
 pad=$(create iPad-Air-11-inch-M3)
 phone=$(create iPhone-16)
 echo "$pad" > iPad-Air-11-inch-M3.id
 echo "$phone" > iPhone-16.id
 for id in "$pad" "$phone";do xcrun simctl bootstatus "$id" -b;done
 bash build.sh "$pad" "$phone"
 node bench.mjs iPad-Air-11-inch-M3/appium iPad-Air-11-inch-M3/agent iPhone-16/agent iPhone-16/appium
 xcrun simctl shutdown "$pad";xcrun simctl delete "$pad";pad=''
 xcrun simctl shutdown "$phone";xcrun simctl delete "$phone";phone=''
fi
if [[ "$mode" != ios ]];then
 mkdir -p "$ANDROID_AVD_HOME"
 echo no | avdmanager create avd -n MtKeys -k 'system-images;android-36;google_apis;arm64-v8a' -d pixel_6
 emulator -avd MtKeys -port 5588 -no-window -no-snapshot -no-boot-anim -gpu auto >"$OUT/emulator.log" 2>&1 &
 emulator_pid=$!
 echo emulator-5588 >Pixel6.id
 for ((i=0;i<180;i++));do
  kill -0 "$emulator_pid"
  if [[ "$(adb -s emulator-5588 shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]];then break;fi
  sleep 1
 done
 adb -s emulator-5588 shell getprop ro.boot.qemu.avd_name |grep -q '^MtKeys'
 bash android/build.sh emulator-5588
 sleep 3
 node bench.mjs Pixel6/appium Pixel6/agent
fi
python3 score.py "$OUT"
echo "$OUT/summary.csv"
