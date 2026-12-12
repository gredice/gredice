#!/usr/bin/env bash
# Requires the two debug APKs from android:verify and a disposable emulator.
set -euo pipefail

: "${ANDROID_SERIAL:?Select a disposable emulator with ANDROID_SERIAL}"
[[ "$ANDROID_SERIAL" =~ ^emulator-[0-9]+$ ]]
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
app=com.gredice.dostava
test_class="$app.data.NativeRecoveryInstrumentedTest"
apk=apps/delivery-android/app/build/outputs/apk

run_instrumentation() {
    local output
    output="$(adb shell am instrument -w "$@" "$app.test/androidx.test.runner.AndroidJUnitRunner" | tr -d '\r')"
    printf '%s\n' "$output"
    # adb can exit successfully even if the test process crashed.
    grep -Eq '^OK \([1-9][0-9]* tests?\)$' <<<"$output"
}

adb install -r -t "$apk/debug/app-debug.apk"
adb install -r -t "$apk/androidTest/debug/app-debug-androidTest.apk"
sdk="$(adb shell getprop ro.build.version.sdk | tr -d '\r')"
if (( sdk >= 33 )); then
    adb shell pm revoke "$app" android.permission.POST_NOTIFICATIONS
fi
run_instrumentation
run_instrumentation -e class "$test_class" -e recovery save
adb shell am force-stop "$app"
run_instrumentation -e class "$test_class" -e recovery restore
if (( sdk >= 33 )); then
    adb shell pm grant "$app" android.permission.POST_NOTIFICATIONS
    run_instrumentation -e class "$app.navigation.CarActiveRouteReturnNotifierInstrumentedTest"
fi
