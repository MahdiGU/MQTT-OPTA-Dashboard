# Opta 4.8.0: crash diagnostics and watchdog

Branch `Opta_Crash_Diagnostics`, based on `Opta_Connection_Auto_Reset`. No merge or controller upload. The installed controller continues running its existing firmware until the owner flashes this release.

## Recovery and evidence

```mermaid
flowchart LR
  A[Normal operation: phase breadcrumbs and memory snapshots] --> B[Mbed fatal error or operation stuck]
  B --> C[Minimal retained RAM record]
  C --> D[Hardware watchdog resets main Opta]
  D --> E[Boot validates retained record]
  E --> F[Commit to existing user filesystem]
  F --> G[Replay report with normal MQTT telemetry]
  G --> H[EMQX webhook and existing Supabase ingestion]
  H --> I[Farm-restricted device_crash_reports table]
```

`mbed_error_hook()` copies the Mbed error status, error address/value, thread ID/entry/stack addresses and Cortex-M fault registers (CFSR, HFSR, BFAR, MMFAR). It also keeps the last operation, uptime, firmware version and most recent normal-operation heap/stack statistics. BFAR/MMFAR are meaningful only when the corresponding CFSR validity bits are set. Statuses and addresses are transmitted as unsigned 32-bit numbers; an error status can be reinterpreted as signed or hexadecimal during analysis.

The hook performs no filesystem, network, Serial, RTOS statistics or heap-allocation operations. The pinned core also invokes the hook for `mbed_warning()`; a lock-free fatal-in-progress flag filters those warnings so they cannot occupy the pending crash slot. It does not dereference the recorded stack addresses or collect a full memory dump/backtrace. Severe corruption can prevent the hook from running. The recorded operation/uptime precedes the error; memory/epoch snapshots can be approximately a minute older. An epoch of zero means no valid NTP time was available in the snapshot, not an ingestion failure.

Two CRC-protected heartbeat slots and a pending incident live in the linker's `.keep.uninitialized` / NOLOAD RAM section. Cortex-M7 cache lines are cleaned to SRAM. Each heartbeat alternates slots, allowing an interrupted update to leave the preceding complete record available. A pending report takes priority over a second incident until it is committed to flash; startup failures must not overwrite the original evidence.

On reboot, a valid pending fatal/software-reset report is recovered first. Otherwise, hardware watchdog reset flags plus a valid preceding heartbeat produce a `watchdog` report identifying the last operation. Reset flags are sampled before this application clears them. Whether the board bootloader preserves these flags and retained SRAM must be verified on the physical OPTA; compile/link checks alone cannot prove this. A full power loss before post-boot flash commit can lose a RAM-only report.

For fatal/software reports, `reset_flags` describes the boot at the beginning of the failing run; a watchdog-only report uses the flags observed on its recovery boot. The report's `kind` distinguishes the incident. A zero/stale reset flag alone must not be used to rule out a watchdog reset if the bootloader cleared hardware flags first.

## Watchdog and the ten-minute outage policy

The independent Mbed hardware watchdog starts early in setup, before expansion/network initialization. Its requested timeout is the smaller of 30,000 ms and the target's reported maximum. `diagnostics.watchdog_ms` reports the enabled timeout, or zero if arming failed.

It is fed only when a major operation returns to setup or the main loop: expansion update, Wi-Fi handling, MQTT handling, NTP handling or telemetry processing. There are no background or error-handler feeds. Separate completed-operation checkpoints prevent several legitimate slow operations from adding up to a false timeout. A single library operation that fails to return within the watchdog interval can cause an earlier reset; an unusually slow but legitimate operation can do so too. This needs testing on the field network.

The existing ten-minute continuous Wi-Fi/IP/MQTT outage timer remains in place when execution is progressing. Attempts continue, connection recovery cancels that timer, and the timeout saves a `connection_timeout` diagnostic before `NVIC_SystemReset()`. A stalled operation is handled by the hardware watchdog rather than waiting for the ten-minute software check. Neither mechanism proves end-to-end Supabase delivery or power-cycles the router/expansion.

Every restart still sets main relays D0–D3 OFF and discards unsent normal RAM telemetry. This is the previously approved startup behavior. There is no new equipment command or automatic relay restoration.

## Local journal: mount only, never format

The firmware checks the MBR and accepts only the standard, non-overlapping Opta user partition 4 at 7–14 MiB. It tries the existing LittleFS filesystem, then FAT. It never creates partitions, formats a filesystem or directly erases QSPI. Wi-Fi/certificates, OTA, provisioning and other user files are not intentionally modified. Only the `elmajd-crash` directory is used.

Two alternating `bank-a.v1` / `bank-b.v1` files hold a checksummed journal of the eight most recent incidents. A new inactive bank is flushed, synchronized, closed and read back before the in-memory active bank changes and the pending RAM incident is cleared. On boot, the newest valid bank wins. Filesystem/device power-failure behavior is still relevant; this is not a guarantee against every storage failure. Flash is written for new incidents, not each loop or telemetry sample.

If the user partition/layout/filesystem is unavailable, the firmware logs that fact and retains the pending incident in RAM for cloud replay. `flash_ready=false` signals that local flash persistence is unavailable. If a mounted filesystem rejects the commit, the incident also stays pending. In that fallback, the first uncommitted incident is preserved across compatible warm resets, while later incidents can be omitted; a power cut can lose the pending record. **Do not run QSPIFormat to fix this automatically:** formatting would erase unrelated board data and requires a separate commissioning plan.

## Cloud transport and storage

No new MQTT topic, broker rule, credentials or Edge Function deployment is needed. `opta/outputs` and the existing authenticated EMQX webhook carry an optional `diagnostics` object. Normal telemetry and plain-text equipment commands keep QoS 0 / retain off. `schema=2`, `field-io-v4`, all I/O mappings, cistern polarity and fan-based temperature estimation stay compatible with Android 1.27.0.

Memory statistics are sampled during normal operation about once per minute. One telemetry message per minute includes the health snapshot and, if available, one saved incident. The newest incident is offered first after boot, then journal entries cycle. Failed MQTT publishes do not advance the minute timer or report cursor. A successful QoS-0 publish is not a cloud acknowledgement: reports are not deleted on success and continue to replay, with at most eight retained local incidents. Prolonged offline operation and more than eight later incidents can evict older local reports before delivery.

The deployed SQL migration `20261230112740_opta_crash_diagnostics` preserves registered-device/topic checks and field-I/O normalization. After ordinary ingestion, it validates optional diagnostics and stores a whitelist of bounded fields in `public.device_crash_reports`, keyed by farm/device/report ID. Replays use `ON CONFLICT DO NOTHING`; duplicates do not update rows. Invalid optional reports are ignored, identity-mismatched telemetry does not create incident records, and existing firmware without diagnostics follows the previous route.

Authenticated farm members can read reports through RLS; clients cannot insert/update/delete them. Ingestion remains service-role-only. Sensor retention jobs do not include this table, so the seven-day raw / thirty-day five-minute cleanup does not remove crash incidents. No production, flock, feed, packaging, alarm, email or phone notification behavior changes.

In Supabase **Table Editor → device_crash_reports**, sort `received_at` descending. `report` contains the detailed context; `reported_epoch` is the last captured snapshot time and may be zero. Normal operation produces no incident row. A SQL inspection example:

```sql
select received_at, device_id, kind, firmware_version, phase,
       report->>'error_status' as error_status,
       report->>'error_address' as error_address,
       report->>'heap_current' as heap_current,
       report->>'heap_peak' as heap_peak,
       report->>'heap_failures' as heap_failures,
       report
from public.device_crash_reports
order by received_at desc
limit 20;
```

Heap counters describe Mbed-tracked allocations/reserved space and allocation failures, not a complete measurement of fragmentation or all available physical RAM. Stack statistics are aggregate high-water/reservation figures; they do not identify every thread's remaining stack. These measurements provide evidence for diagnosis, not proof that a memory leak caused the previous crash.

Minute-rate health snapshots also appear in normal raw telemetry. For example, inspect the last two hours without scanning all history:

```sql
select recorded_at,
       raw_payload#>>'{diagnostics,heap_current}' as heap_current,
       raw_payload#>>'{diagnostics,heap_peak}' as heap_peak,
       raw_payload#>>'{diagnostics,heap_failures}' as heap_failures,
       raw_payload#>>'{diagnostics,stack_max}' as stack_max,
       raw_payload#>>'{diagnostics,flash_ready}' as flash_ready,
       raw_payload#>>'{diagnostics,watchdog_ms}' as watchdog_ms
from public.telemetry
where recorded_at > now() - interval '2 hours'
  and raw_payload ? 'diagnostics'
order by recorded_at desc;
```

## Symbols and packages

Use the complete `ElMAJD-OPTA-4.8.0-crash-diagnostics.zip` source package and fill private Wi-Fi/MQTT values in its new `Config.h`. Do not replace that file with an older header. The source package intentionally contains placeholders and cannot connect until configured.

Toolchain: Arduino CLI 1.4.1, `arduino:mbed_opta@4.6.0`, `ArduinoMqttClient@0.1.8`, `Arduino_Opta_Blueprint@0.2.9`.

```text
arduino-cli compile --fqbn arduino:mbed_opta:opta --jobs 2 firmware/opta_mqtt_control_v4_0_phase1 --output-dir diagnostics-build
arm-none-eabi-addr2line -e diagnostics-build/opta_mqtt_control_v4_0_phase1.ino.elf -a -f -C 0xERROR_ADDRESS
```

**Save the ELF and map from the exact privately configured build that is flashed.** Recompiling, changing credentials/configuration or using another compiler can move addresses. The distributed reference-symbol archive matches only the placeholder configuration build; it must not be assumed to match an installed private build. Keep private binaries/ELFs private because compiled configuration can contain credentials.

## Verification and remaining acceptance

Automated verification covers corrupt/torn records and journal banks, generation rollover, the eight-entry bound, deduplication, MBR signature/layout/overlap checks, maximum register values, diagnostics packet limits and fallback to ordinary telemetry. Existing real-I/O and ten-minute recovery tests also run. The complete firmware compiles against the pinned toolchain. Link checks confirm a strong application `mbed_error_hook` and retained records in an ALLOC-only NOLOAD section outside `.bss`.

Transactional Supabase tests exercise valid/invalid reports, duplicate replay, field sanitization, the actual ingestion RPC, service-only writes, member reads and denial to another identity. Fixtures roll back. Live 4.7 ingestion remains current after migration. Security/performance/health issue checks completed without critical findings.

Physical acceptance is **pending**, on a bench setup where the normal relay-OFF restart is safe:

1. Flash the privately configured build and confirm `4.8.0-crash-diagnostics`; save its exact ELF/map.
2. Inspect startup diagnostics for watchdog arming, mounted user filesystem and successful journal commit. If no filesystem is available, report that condition before treating local storage as commissioned.
3. On a deliberately instrumented bench build, first issue a nonfatal Mbed warning and confirm it is not treated as a crash. Then exercise a controlled Mbed fatal error and a separate non-returning operation. Confirm automatic restart, correct report kind/phase and preservation through the installed bootloader. No remotely callable crash/hang test is included in the production firmware.
4. Restore connectivity and verify a corresponding `device_crash_reports` row, without duplicate rows on replay. Check error addresses against the matching ELF.
5. After a verified flash commit, power-cycle and confirm local replay still works. Test an interrupted inactive-bank write on a bench unit; do not interrupt flash operations on the deployed farm controller for this check.
6. Verify successful reconnection before ten minutes cancels the outage timer; a progressing ten-minute outage resets as before. Confirm normal weak-Wi-Fi attempts do not cause unwanted watchdog cycles.
7. Run at least a 48-hour soak test, inspect heap/stack trends and confirm the existing inputs, commands and phone views still work.

This implementation preserves evidence for future incidents; it cannot recover the erased context of the earlier 4.6.0 crash or establish that crash's root cause retroactively.
