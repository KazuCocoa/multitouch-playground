#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/build-tools/36.0.0:$PATH"
jar="$ANDROID_HOME/platforms/android-36/android.jar"
mkdir -p build/classes
aapt2 link -I "$jar" --manifest AndroidManifest.xml -o build/base.apk
javac --release 11 -classpath "$jar" -d build/classes Main.java
d8 --min-api 28 --lib "$jar" --output build build/classes/lab/touch/keys/*.class
(cd build && zip -q base.apk classes.dex)
zipalign -f 4 build/base.apk build/keys.apk
if [ ! -f build/local.jks ]; then
 keytool -genkeypair -keystore build/local.jks -storepass android -keypass android -alias local -dname CN=Debug -keyalg RSA -validity 3650
fi
apksigner sign --ks build/local.jks --ks-pass pass:android build/keys.apk
apksigner verify build/keys.apk
if [ "$#" -gt 0 ];then
 adb -s "$1" install -r build/keys.apk
 adb -s "$1" shell am start -n lab.touch.keys/.Main
fi
