# Opta 4.7.0: ten-minute connection outage reset

Branch `Opta_Connection_Auto_Reset`, based on `Android_Interactive_History`. No merge. The user approved the displayed ten-minute automatic-reset proposal after reviewing the relay-OFF and RAM-buffer consequences. No device upload, remote reset, broker setting change, app build or Supabase migration is included in this implementation.

## Behavior

`checkConnectionRecovery()` runs before and after the existing main loop. It observes usable Wi-Fi (`WL_CONNECTED` and a nonzero local IP) and the MQTT client's connected state. Both must be present to cancel the outage timer. `ConnectionRecovery.h` contains the small, allocation-free timer used by that function and by the host tests.

- On the first unsuccessful observation, start a ten-minute continuous-outage timer. Startup without connectivity also starts this timer.
- Keep existing Wi-Fi and MQTT retries. Their configured intervals remain 20 seconds and 5 seconds, respectively, in addition to the duration of each attempt.
- Failed retries and repeated checks do not move the start time.
- A restored connection cancels the timer, including at the deadline if the ready state is observed before resetting. A later outage starts a fresh timer.
- At or after 600,000 elapsed milliseconds while still disconnected, request a main-OPTA software reset with `NVIC_SystemReset()`.

There are three transition logs: outage started, connection restored/reset cancelled, and reset due. They use the existing non-waiting USB serial guards. The reset path deliberately avoids network teardown, serial flushing or an extra delay. Unsigned subtraction handles the 32-bit `millis()` rollover. `Config::CONNECTION_RESET_MS` is the single timeout setting, with a positive/half-range compile-time check.

MQTT is the internet-reachability proxy; there is no new ping or HTTP probe. A connected repeater with no working upstream internet is handled when MQTT detects the broken connection. The ten-minute countdown begins when the firmware observes failure, not necessarily at the instant of the physical outage. A broker outage or rejected connection also triggers this policy. Server ingestion success is not acknowledged with QoS 0, so a healthy broker connection does not prove Supabase ingestion health.

## Reset effects and limits

The behavior is intentionally the reviewed software-timer proposal. Main relay D0–D3 startup states remain OFF. Existing unsent samples in the 120-frame RAM buffer are lost on reset; saved cloud records are unaffected. The router/repeater and expansion are not power-cycled. With a continuing outage, the restart policy repeats after each boot.

This adds no hardware watchdog. If a network, DNS or expansion call fails to return, the loop cannot run this timer. Even during normal operation, the actual reset can occur later than the deadline if a call spans it; the check requests reset at the next opportunity. It is not a precisely scheduled hardware reset or a guarantee against every firmware hang.

Fan/pad/cistern/power/feed mappings, raw cistern polarity, schema 2, `field-io-v4`, commands, QoS 0/retain settings, timestamp synchronization and cloud data flow are preserved. The firmware reports `4.7.0-connection-recovery`. Android 1.27.0 works with it without an update.

## Verification

Host C++ tests run the actual timer used by the sketch and cover a cold start at `millis()==0`, one millisecond before/at the deadline, repeated failed attempts, two checks per iteration, successful recovery cancelling the reset, a fresh outage after recovery, long healthy uptime, and counter rollover. Existing physical-I/O and maximum-payload tests run with the new firmware version. A firmware-only GitHub workflow compiles the complete sketch with the pinned Opta core and libraries and saves the compile output.

Toolchain: Arduino CLI 1.4.1, `arduino:mbed_opta@4.6.0`, `ArduinoMqttClient@0.1.8`, `Arduino_Opta_Blueprint@0.2.9`.

## Owner's field test

Use the complete new sketch folder, including `ConnectionRecovery.h`. Populate the private Wi-Fi/MQTT connection values in the new `Config.h`; its public package has placeholders. Keep the new timeout and version when transferring private values, rather than replacing the header with an old one.

On an appropriate test setup with the reviewed relay restart behavior, confirm version 4.7.0, then:

1. Restore a connection before ten minutes. Confirm the cancellation log, resumed telemetry and unchanged boot identity/uptime.
2. Leave Wi-Fi unavailable for more than ten minutes. Confirm reset, fresh boot identity/uptime and reconnect after the network returns.
3. Leave Wi-Fi available but interrupt the broker path. Confirm the same behavior after MQTT has detected disconnection.
4. Check D0–D3 startup OFF and all existing input mappings after boot. Expect unreplayed RAM samples to be lost at reset.

These are device acceptance steps, not claims of a completed physical test. The installed controller continues running its existing firmware until the owner flashes this version.
