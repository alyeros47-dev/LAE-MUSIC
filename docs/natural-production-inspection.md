# Natural Voice Studio inspection

The inspection branch recovers PR #63 on top of main at 0354695. The two phase-one notes are historical. Migration 051 adds the old provider job table with its own guarded rollback. No other migration changes. A separately developed pricing branch has its own migration sequence. Recheck ordering before any future release combining those branches.

## Personal inspection

Run the inspection server behind an authenticated private preview or on loopback. It relies on that boundary for access and has no connection to the live account database or the paid generation routes. Keep it off the public internet. The server uses port 3000 and serves both / and /studio/recording. Microphones require a secure browser context. Open the link directly in a browser and grant mic permission. Use wired headphones.

Install the optional CPU worker outside the application directory on a suitable computer. This inspection used Python 3.12, NumPy, SciPy, ONNX Runtime, two CPU inference threads and the official Spleeter five-source checkpoint converted to ONNX. The model release and hashes are pinned below. Do not commit model binaries or user recordings.

```sh
work=$(mktemp -d)
python3 -m venv "$work/env"
"$work/env/bin/python" -m pip install -r scripts/natural-stems/requirements.txt
base=https://github.com/matthewbae/spleeter-onnx-models/releases/download/spleeter-5stems-onnx-v1
while read -r checksum file; do
  curl -fsSL "$base/$file" -o "$work/$file" || exit 1
  echo "$checksum  $work/$file" | sha256sum -c - || exit 1
done < scripts/natural-stems/checksums.txt
LAE_STEM_MODELS="$work" LAE_STEM_PYTHON="$work/env/bin/python" node scripts/natural-inspection.cjs
```

For this Cloud workspace specifically, the existing inspection assets can be reused after a sleep or restart.

```sh
HOST=0.0.0.0 PORT=3000 LAE_STEM_MODELS=/workspace/voice-review LAE_STEM_PYTHONPATH=/workspace/voice-review/dep node scripts/natural-inspection.cjs
```

The standalone backup can be built with `node scripts/natural-standalone.cjs > LAE-Voice-Studio.html`. It needs no network resources and excludes separation and account selection. Some browsers restrict microphone access from local files. Use the HTTPS preview for those browsers.

## Processing and privacy

- Choose an instrumental, the built-in original piano practice track, or a full song. Browser codecs determine which files decode. Maximum duration is four minutes and input is capped at 100 MiB. Mono and stereo are supported.
- The local worker processes only a full song submitted for separation with explicit permission. The browser sends decoded 44.1 kHz stereo PCM in bounded chunks. There is no paid provider fallback. The worker verifies model hashes before inference. Basic outputs vocals and backing. Full adds bass, drums, piano and other. Instrument bleed and quiet or empty tracks are possible.
- Temporary files are owner-scoped with a random access key. Input is removed on worker exit. Results expire after 30 minutes of inactivity while the process runs, or on changing songs. Expired jobs and interrupted processes require a fresh upload. Crashes may leave unreferenced temporary directories, so use ephemeral storage. The preview runs one separation at a time.
- The microphone, imported vocal, monitoring, effects, mixing and WAV encoding stay on device. No voice training or replacement. The raw vocal is retained in memory for comparison. Reloading or closing discards unsaved work.
- Natural applies light cleanup with no pitch shift. Studio Quality adds adaptive spectral noise reduction, restrained pitch-synchronous overlap-add, presence shaping, de-essing and compression. Advanced exposes the controls. Pitch correction follows nearby chromatic notes on periodic passages. It cannot distinguish every intentional slide. Compare with Natural and reduce the amount when needed.
- The recording worklet schedules playback and capture on one clock without mic monitoring. Compensate device latency with the timing slider. Automatic mixing balances active levels and ducks the backing beneath the voice. The final pass adjusts overall gain and applies a soft peak ceiling. Preview and export share the same rendered buffer. This is an automatic first pass, without a guaranteed LUFS or true-peak target.

## Main application integration

The existing main application requires LAE_NATURAL_RECORDING_ENABLED=1 plus explicit LAE_RECORDING_TEST_ARTIST_IDS, a signed-in Creator and a database with migration 051. Keep LAE_STEM_SEPARATION_PAID_ENABLED unset. With the local worker configured, the page uses the existing ownership-checked Studio output route for a completed Creator clip, then the same CPU path as an upload. The private inspection deliberately has no live library. Use a downloaded song for inspection. Customer charges, historical accounts and publishing are untouched.

The PR #63 MusicAPI adapter remains dormant for compatibility. Its dedicated tests use a mock provider to exercise permissions and duplicate reservations. The new CPU integration uses real audio, independent of the paid adapter. Before production, check hosting capacity and storage cleanup, review pretrained model rights, and test actual hardware latency and sound quality on physical phones.

## Verification

- Run npm test, npm run test:natural-recording:browser and the isolated PostgreSQL tests with a disposable lae_music_ci database.
- For actual audio acceptance, place a licensed example.mp3 and a 48 kHz mono PCM live-take.wav with audible singing in an outside directory. Start the private CPU server. Run `LAE_AUDIO_EVIDENCE=/absolute/directory node tests/natural-recording-production.cjs`. The automated microphone source is file-backed. The browser runs the real AudioWorklet, processing worker, previews, separation and WAV downloads. Check the two source modes, unchanged original after export and saved audio. Hardware and acoustic quality need a human listening test.
- The inspection used the [Spleeter example](https://github.com/deezer/spleeter/blob/master/audio_example.mp3), an excerpt of [Slow Motion Dream](https://dig.ccmixter.org/files/stevieb357/34740) by Steven M Bryant feat. CSoul, Alex Beroza and Robert Siekawitch, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). A separated vocal was resampled for input. The test rendered new short mixes. No third-party audio is included in this branch.
- Model information is available from [Deezer](https://github.com/deezer/spleeter) and the [ONNX conversion project](https://github.com/matthewbae/spleeter-onnx-models). Review the [notice](https://github.com/matthewbae/spleeter-onnx-models/blob/main/NOTICE) before commercial use.
