#!/bin/bash
set -eu
dir=$(cd "$(dirname "$0")" && pwd)
mkdir -p standalone/Probe.xcodeproj
cp "$dir/Trace.h" standalone/
sed '/PrivateHeaders/d' "$dir/${3:-Direct.m}" > standalone/Direct.m
cat > standalone/Probe.xcodeproj/project.pbxproj <<'PBX'
// !$*UTF8*$!
{archiveVersion = 1; classes = {}; objectVersion = 56; objects = {
 A00000000000000000000001 = {isa = PBXProject; buildConfigurationList = A00000000000000000000002; compatibilityVersion = "Xcode 14.0"; developmentRegion = en; knownRegions = (en,); mainGroup = A00000000000000000000004; targets = (A00000000000000000000005,);};
 A00000000000000000000002 = {isa = XCConfigurationList;buildConfigurations = (A00000000000000000000003,);defaultConfigurationName = Debug;};
 A00000000000000000000003 = {isa = XCBuildConfiguration;name = Debug;buildSettings = {SDKROOT = iphoneos; IPHONEOS_DEPLOYMENT_TARGET = 17.0; CLANG_ENABLE_MODULES = YES; CLANG_ENABLE_OBJC_ARC = YES;};};
 A00000000000000000000004 = {isa = PBXGroup;children = (A00000000000000000000006,A00000000000000000000007,);sourceTree = "<group>";};
 A00000000000000000000005 = {isa = PBXNativeTarget; buildConfigurationList = A00000000000000000000008; buildPhases = (A0000000000000000000000A,);buildRules = ();dependencies = ();name = Probe;productName = Probe;productReference = A00000000000000000000006;productType = "com.apple.product-type.bundle.ui-testing";};
 A00000000000000000000006 = {isa = PBXFileReference;explicitFileType = wrapper.cfbundle;path = Probe.xctest;sourceTree = BUILT_PRODUCTS_DIR;};
 A00000000000000000000007 = {isa = PBXFileReference;lastKnownFileType = sourcecode.c.objc;path = Direct.m;sourceTree = "<group>";};
 A00000000000000000000008 = {isa = XCConfigurationList;buildConfigurations = (A00000000000000000000009,);defaultConfigurationName = Debug;};
 A00000000000000000000009 = {isa = XCBuildConfiguration; name = Debug;buildSettings = {GENERATE_INFOPLIST_FILE = YES; PRODUCT_BUNDLE_IDENTIFIER = lab.touch.Probe; PRODUCT_NAME = Probe; TARGETED_DEVICE_FAMILY = "1,2";};};
 A0000000000000000000000A = {isa = PBXSourcesBuildPhase;buildActionMask = 2147483647;files = (A0000000000000000000000B,);runOnlyForDeploymentPostprocessing = 0;};
 A0000000000000000000000B = {isa = PBXBuildFile;fileRef = A00000000000000000000007;};
};rootObject = A00000000000000000000001;}
PBX
xcodebuild -project standalone/Probe.xcodeproj -scheme Probe -destination "id=$1" -derivedDataPath "$PWD/clean-build" test >"$2.log" 2>&1
cp "$(xcrun simctl get_app_container "$1" lab.touch.Keys data)/Documents/events.ndjson" "$2.ndjson"
