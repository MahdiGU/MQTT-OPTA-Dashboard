# ElMAJD Opta firmware 4.8.0 — crash diagnostics and field wiring

Use every .ino/.cpp/.h file in this folder together. The sketch retains its original folder name. This firmware replaces analog temperature sampling and simulated feeding feedback.

## Crash diagnostics

Version **4.8.0-crash-diagnostics** adds a minimal Mbed error recorder, retained-RAM phase/memory context, an independent hardware watchdog and an eight-incident journal in an existing user filesystem. It never formats or repartitions QSPI. Reports replay through the existing MQTT route to the deployed Supabase `device_crash_reports` table. Read the [storage limitations, exact-build symbols and physical acceptance procedure](../../docs/phase-1/crash-diagnostics-4.8.0.md) before commissioning. No Android update is required.

## Automatic connection recovery

Version **4.7.0-connection-recovery** adds the owner's approved automatic reset after ten continuous minutes without usable Wi-Fi/IP and an MQTT broker connection. Existing attempts continue (20 seconds between Wi-Fi attempts and 5 seconds between failed MQTT attempts, plus each call's duration). Failed retries do not restart the outage timer. A healthy Wi-Fi/IP plus MQTT connection cancels it, and a subsequent outage receives its own ten-minute window. Initial startup without a connection is covered too.

The timer uses unsigned `millis()` elapsed time, including counter rollover, and is checked before and after each main loop. A software reset uses `NVIC_SystemReset()` without waiting for network cleanup or serial flushing. The next boot repeats normal setup and retry behavior. If the network remains unavailable, reset cycles repeat. MQTT reachability is the internet proxy; keep-alive detection can delay the start of the timer. This does not test whether Supabase has accepted each message.

As approved, startup sets main-board D0–D3 OFF and clears unsent RAM telemetry. The 4.7.0 software-timer change did not power-cycle the repeater/expansion or handle a stuck library call. Version 4.8.0 adds the separate hardware watchdog described above. No Android or Supabase update is required; current Android 1.27.0 and `field-io-v4` remain compatible. See the [validation and field procedure](../../docs/phase-1/connection-auto-reset-4.7.0.md).

| Main OPTA WiFi terminal | Function |
| --- | --- |
| I1 | Spare digital input, no ADC sampling |
| I2 | STEG supplies the farm |
| I3 | Generator supplies the farm |
| I4 / I5 / I6 / I7 | Feeding levels 1 / 2 / 3 / 4, shared across all four rows |
| I8 | Spare digital input |

| AFX00005 expansion, slot 0 | Function |
| --- | --- |
| I1 | V4 |
| I2 | V1 |
| I3 | V8 |
| I4 | V3 |
| I5 | V6 |
| I6 | V7 |
| I7 | V2 + V5 shared running feedback |
| I8 | Right cooling pad |
| I9 | Left cooling pad |
| I10 | Cisterns 1 + 2 + 3 shared full/empty feedback |
| I11 | Cistern 4 |
| I12–I16 | Spare digital inputs, published in expansion_inputs |

Main inputs and all 16 expansion inputs are digital. No analogRead/ADC initialization is performed. Relay D0–D3 and LED commands remain available; expansion relays are not newly controlled.

## Temperature and configuration

The payload identifies io_profile=field-io-v4 and temperature_source=fan_estimate. The firmware publishes i1 with null volts/temp_c and fault=1 because there is no analog sensor. Supabase calculates the estimate from the seven independent fan stages and stores the correct estimate validity.

Shared Configuration in Android 1.25.1 sets the first-stage threshold (default 20 °C) and manual full/empty/unknown silo states. V2/V5 count once; each additional active stage adds 0.8 °C. Zero stages gives a below-threshold inference; all seven give a saturated lower bound (24.8 °C by default). Actual temperature may be higher. Saving this threshold does not configure the external fan controller.

See the [wiring/specification addendum, alarm limitations and field checks](../../docs/phase-5/12-field-io-estimated-temperature.md).

## Build and commissioning

- Arduino CLI 1.4.1 or Arduino IDE 2.x.
- Board package arduino:mbed_opta@4.6.0; board arduino:mbed_opta:opta.
- Libraries ArduinoMqttClient@0.1.8 and Arduino_Opta_Blueprint@0.2.9.
- Fill only private WiFi/MQTT connection values in the new Config.h. Public values are placeholders. Do not replace the header with an older version.

Compile the whole sketch folder using arduino-cli compile --fqbn arduino:mbed_opta:opta firmware/opta_mqtt_control_v4_0_phase1.

Telemetry is published to opta/outputs every five seconds, QoS 0, retain off. Commands on opta/cmd are plain strings such as D0 ON, LED2 OFF and ALL OFF. Existing NTP timestamps and the 120-frame oldest-first RAM buffer remain; the buffer does not survive a power cycle.

Feedback fields: fan_feedback (V1–V8 display bits), cooling_pads (left/right bits), cistern_feedback (C1/C2/C3/C4 bits), power_sources (STEG/generator bits), feed_chains (16 row-major bits), feed_chains_mode=shared_levels, and expansion_inputs (I1–I16). A failed expansion read produces null expansion feedback while main-board power/feeding feedback remain available.

After flashing, confirm 4.8.0-crash-diagnostics in Communication and test each terminal, especially shared V2/V5 and C1/C2/C3 and pad sides. Android 1.25.1 or later supports this profile; the current build is 1.27.0. New history accumulates without rewriting old measurements or deleting production records. Cistern electrical zero is interpreted as full by app 1.26.1 and later; electrical one is empty.

This revision changes fan feedback to I1/V4, I2/V1, I3/V8, I4/V3, I5/V6, I6/V7, I7/V2+V5. Earlier profiles retain their previous wiring interpretation in Supabase. Only STEG/generator changeovers notify the phone; other equipment alerts and Gmail alarm fallback are disabled. Feed inventory is cloud-managed: 15 t per silo, one combined delivery in tonnes filling S1 then S2, daily flock × 120 g consumption, equal draw while both have feed. Main LED assignment remains a proposal. See [current delivery notes](../../docs/phase-5/15-combined-feed-clean-live-view.md).

See the [current fan wiring addendum](../../docs/phase-5/16-fan-mapping-v2-v5.md). Install Android 1.25.1 before flashing this profile.
