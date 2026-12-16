#!/usr/bin/env bash
set -euo pipefail
mkdir -p evidence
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
adb install -r apk/app-debug.apk
adb install -r testapk/app-debug-androidTest.apk
adb shell pm grant com.laemusic.listener.preview.preferences android.permission.POST_NOTIFICATIONS
run_case() {
  local test_case="$1" output="$2"
  adb shell am instrument -w -r -e class "$test_case" com.laemusic.listener.preview.preferences.test/androidx.test.runner.AndroidJUnitRunner > "evidence/$output.txt"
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
run_case com.laemusic.listener.ListenerRegistrationTest native-listener-auth || failed=1
for screen in shared-song-after-registration native-auth-existing-premium; do
  adb pull "/sdcard/Android/data/com.laemusic.listener.preview.preferences/files/$screen.png" "evidence/$screen.png" || true
done
for screen in discover home explore preferences; do
  adb pull "/sdcard/Android/data/com.laemusic.listener.preview.preferences/files/$screen.png" "evidence/$screen-fixture.png" || true
done
# Reproduce the storage-low scheduler hold while physical disk space is ample.
# User-requested downloads must use explicit space checks, not this global flag.
adb shell cmd devicestoragemonitor force-low -f
adb shell dumpsys devicestoragemonitor > evidence/forced-storage-low.txt
if run_case 'com.laemusic.listener.OfflinePersistenceTest#prepare' offline-before-reboot; then
adb shell cmd devicestoragemonitor reset -f
adb shell am force-stop com.laemusic.listener.preview.preferences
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
adb shell pm clear com.laemusic.listener.preview.preferences
adb shell pm grant com.laemusic.listener.preview.preferences android.permission.POST_NOTIFICATIONS
run_case com.laemusic.listener.GuestDesignScreensTest public-design-screens || failed=1
for screen in discover home explore preferences; do
  adb pull "/sdcard/Android/data/com.laemusic.listener.preview.preferences/files/$screen-public.png" "evidence/$screen-public.png" || true
done
adb shell am force-stop com.laemusic.listener.preview.preferences
exit "$failed"
