#!/usr/bin/env bash
set -euo pipefail
mkdir -p evidence
# These overrides are used only on disposable CI emulators for the isolated
# inspection package. Existing debug checks keep their original defaults.
inspection_id="${LAE_TEST_APP_ID:-com.laemusic.listener.preview.preferences}"
inspection_apk="${LAE_TEST_APP_APK:-apk/app-debug.apk}"
inspection_tests="${LAE_TEST_TEST_APK:-testapk/app-debug-androidTest.apk}"
capture_failure() {
  local code=$?
  if [ "$code" -ne 0 ]; then
    adb shell screencap -p /sdcard/lae-check-failure.png || true
    adb pull /sdcard/lae-check-failure.png evidence/failure.png || true
    adb logcat -d -t 500 > evidence/failure-logcat.txt || true
  fi
  return "$code"
}
trap capture_failure EXIT
if [ "${LAE_CHECK_COEXISTENCE:-0}" = "1" ]; then
  adb install original-preview.apk > evidence/original-preview-install.txt 2>&1
  grep -q Success evidence/original-preview-install.txt
  adb shell run-as com.laemusic.listener.preview.preferences mkdir -p files
  adb shell run-as com.laemusic.listener.preview.preferences touch files/inspection-preserve-marker
  adb install official-v6.apk > evidence/official-v6-install.txt 2>&1
  grep -q Success evidence/official-v6-install.txt
fi
adb install -r "$inspection_apk"
adb install -r "$inspection_tests"
adb shell pm grant "$inspection_id" android.permission.POST_NOTIFICATIONS
run_case() {
  local test_case="$1" output="$2"
  adb shell am instrument -w -r -e class "$test_case" "$inspection_id.test/androidx.test.runner.AndroidJUnitRunner" > "evidence/$output.txt"
  cat "evidence/$output.txt"
  python3 - "evidence/$output.txt" <<'PYTEST'
import re,sys
text=open(sys.argv[1]).read()
assert re.search(r"OK \([0-9]+ tests?\)",text), "Android instrumentation did not report success"
assert not re.search(r"FAILURES!!!|INSTRUMENTATION_FAILED|Process crashed",text)
PYTEST
}
failed=0
run_case com.laemusic.listener.NativeListeningTest native-listening || failed=1
for screen in discover home explore preferences; do
  adb pull "/sdcard/Android/data/$inspection_id/files/$screen.png" "evidence/$screen-fixture.png" || true
done
# Reproduce the storage-low scheduler hold while physical disk space is ample.
# User-requested downloads must use explicit space checks, not this global flag.
adb shell cmd devicestoragemonitor force-low -f
adb shell dumpsys devicestoragemonitor > evidence/forced-storage-low.txt
if run_case 'com.laemusic.listener.OfflinePersistenceTest#prepare' offline-before-reboot; then
adb shell cmd devicestoragemonitor reset -f
adb shell am force-stop "$inspection_id"
adb reboot
adb wait-for-device
for i in $(seq 1 90); do
  if [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; then break; fi
  sleep 2
done
[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]
adb shell input keyevent 82
run_case 'com.laemusic.listener.OfflinePersistenceTest#verifyAfterReboot' offline-after-reboot || failed=1
else
  adb shell cmd devicestoragemonitor reset -f
  failed=1
fi
# Capture actual views at a store-compatible phone ratio, without cropping or fabricating UI.
adb shell wm size 1080x1920
adb shell wm density 420
# Read-only screenshots of all three screens using actual published music.
# The test pauses immediately after loading; no purchase or qualifying stream.
adb shell pm clear "$inspection_id"
adb shell pm grant "$inspection_id" android.permission.POST_NOTIFICATIONS
run_case com.laemusic.listener.GuestDesignScreensTest public-design-screens || failed=1
for screen in discover home explore preferences; do
  adb pull "/sdcard/Android/data/$inspection_id/files/$screen-public.png" "evidence/$screen-public.png" || true
done
adb shell am force-stop "$inspection_id"
if [ "${LAE_CHECK_COEXISTENCE:-0}" = "1" ]; then
  adb shell run-as com.laemusic.listener.preview.preferences test -f files/inspection-preserve-marker
  adb shell pm path com.laemusic.listener > evidence/official-v6-still-installed.txt
  test -s evidence/official-v6-still-installed.txt
  adb shell dumpsys package "$inspection_id" > evidence/inspection-package.txt
fi
exit "$failed"
