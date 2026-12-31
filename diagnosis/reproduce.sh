#!/bin/bash
# Run in a fresh checkout after npm ci. No existing devices are selected.
set -euo pipefail
root=$(pwd)
out=$(mktemp -d "$root/runs-diagnosis-XXXXXX")
ln -s "$root/node_modules" "$out/node_modules"
cp bench.mjs client.mjs build.sh main.swift "$out/"
cd "$out"
d="$root/diagnosis"
pad='' server=''
cleanup(){
 set +e
 if [[ -n "$server" ]];then kill "$server";wait "$server";fi
 if [[ -n "$pad" ]];then xcrun simctl shutdown "$pad";xcrun simctl delete "$pad";fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM
for port in 48761 8286 9386;do
 if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null;then echo "Port in use: $port";exit 1;fi
done
mkdir latest
(cd latest; npm pack appium-webdriveragent@17.8.1 --silent; tar xzf appium-webdriveragent-17.8.1.tgz)
pad=$(xcrun simctl create MT-Diagnosis com.apple.CoreSimulator.SimDeviceType.iPad-Air-11-inch-M3 com.apple.CoreSimulator.SimRuntime.iOS-26-5)
xcrun simctl bootstatus "$pad" -b
bash build.sh "$pad"
bash "$d/standalone.sh" "$pad" clean
bash "$d/standalone.sh" "$pad" more Variants.m
bash "$d/probe.sh" "$pad" direct
# Keep Appium in the npm project directory for local driver discovery.
cd "$root"
node_modules/.bin/appium server --address 127.0.0.1 --port 48761 > "$out/server.log" 2>&1 &
server=$!
cd "$out"
MT_EXPLICIT_ZERO=1 MT_ORIGINAL=1 bash "$d/wda.sh" "$pad" iPad-Air-11-inch-M3 wdadiag
xcrun simctl terminate "$pad" com.facebook.WebDriverAgentRunner.xctrunner || true
sleep 2
MT_EXPLICIT_ZERO=1 MT_ORIGINAL=0 bash "$d/wda.sh" "$pad" iPad-Air-11-inch-M3 sorted
python3 "$d/verify.py" "$out/evidence" --extract
echo "$out/evidence"
