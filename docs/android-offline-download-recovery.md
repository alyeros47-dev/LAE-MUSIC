# Android offline download recovery — version 6

## Defect and limits of diagnosis

Version 5 stored `queued` before asynchronous WorkManager enqueue and then read
only that local status. Normal-priority work also required Android's global
storage-not-low signal. A cancelled, failed-before-transfer, missing or rejected
job could leave that row queued permanently, and the duplicate-save guard then
rejected a new attempt. The ordinary scheduler could also defer a user-requested
transfer. Code inspection establishes these defects; the phone's own scheduler
stop reason has not been collected, so no specific OEM restriction is asserted.

The fixture reproduces a terminal cancelled job with the old queued local row,
an interrupted/missing job, and a real worker failure before transfer. Recovery
reads actual WorkManager states, never a timer that invents download progress.

## Changes

- User-requested expedited work, with Android's documented ordinary-work fallback
  if quota is exhausted, and foreground information for older Android versions.
- Explicit free-space checks before scheduling and against actual licensed size,
  replacing the global storage-low constraint. Network and library limits remain.
- Wait for enqueue acknowledgement. Reconcile terminal and missing jobs and show
  a real failure/cancellation with Retry instead of an indefinite stale queue.
- Preserve the work-token guard and make reconciliation conditional on an active
  row so an old callback cannot replace a newer job or completed file.
- Distinguish scheduler waiting, secure preparation, byte progress and verified
  completion. Notifications update with the actual percentage and a Cancel action.
- Show Pause, Cancel, Retry and Remove in Downloads. Queue waiting has no invented
  percentage. Profile identifies the installed version to distinguish old builds.

## Security and validation

The existing Premium/device-proof/server signature/ticket pipeline, private
Keystore AES-GCM files, account ownership, daily offline lease and clock rollback
checks remain. Cancelled partial files cannot become ready. No website, backend,
financial record or paid generation API is changed.

Instrumentation exercises the real WorkManager worker using an isolated signed
licence and audio transport; it does not charge money or contact production for
account writes. It covers terminal queue recovery, pre-transfer failure,
an actual forced Android storage-low scheduling signal with sufficient real disk,
percentage and notification progress, visible controls, pause, cancel, retry,
removal, actual encrypted content and verified 100% completion. It then force
stops/reboots the device and plays through the real media service with network
requests rejected, and checks expiry/access denial without deleting saved audio.
Android 15/16 instrumentation and final release validation are required before
publishing the version 6 delivery files. Results are recorded in the PR/report.
