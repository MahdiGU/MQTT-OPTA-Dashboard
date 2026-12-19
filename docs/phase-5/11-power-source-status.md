# STEG / generator supply status

19 December 2026. Branch `Power_Source_Status`, based on `Fix_Fan_History_Refresh`, no merge. Android 1.20.0 / version code 38. Opta firmware 4.3.1-digital-inputs.

Only main I1/A0 is analog. Main I2–I8 and all sixteen expansion terminals are read digitally, including spare I12–I16. MQTT `expansion_inputs` publishes all sixteen states as a 0–65535 mask (bit 0 I1, bit 15 I16), or null on communication failure. The D1608E API exposes digital input reads without a per-terminal pinMode call. No expansion analog-read method is used.

The owner confirmed two independent feedback contacts: AFX00005 slot 0 I10 is STEG and I11 is the groupe électrogène. A high signal confirms that this source is supplying the farm, rather than merely being available. The firmware reads both channels from the same successful cached expansion input-bank transaction as fan and pad feedback. Existing I1–I9 mappings are retained.

| I10 STEG | I11 generator | Display |
| --- | --- | --- |
| 1 | 0 | STEG supplying the farm |
| 0 | 1 | Generator supplying the farm |
| 0 | 0 | No source confirmed |
| 1 | 1 | Both supply signals active; check feedback contacts |
| Unknown | Unknown | Supply feedback unavailable |

Overview includes a compact supply card with source icons, textual state, separate source indicators and measurement time. French and English are supported. A fresh zero value is kept distinct from missing data. Older firmware explains the 4.3.0 requirement; invalid masks, missing expansion reads, offline sessions and measurements older than 20 seconds cannot select a source. Logout clears the displayed feedback. The card uses existing telemetry events and does not add polling.

MQTT telemetry on `opta/outputs` adds `power_sources`, a two-bit integer: bit 0 is I10/STEG, bit 1 is I11/generator. Values are 0–3; a failed/missing expansion read sends `null`. `io_profile` is `expansion-fans-pads-power-v1`. Sampling, QoS 0, retain off, replay buffering, temperature and relay commands retain their existing behavior. This feature monitors power and does not command a changeover, publish an equipment command or generate an additional alarm.

Supabase ingestion validates the optional mask and stores it in the existing raw payload of telemetry/device_latest. No schema or retention change is needed. Android polling and Realtime adapters, and the browser adapter, expose the same field. Production and flock records are unaffected. The power field is retained in raw telemetry under existing retention; this release does not add a dedicated power-history chart or five-minute power series.

## Installation and acceptance

Install the named 1.20.0 APK over the pilot app and flash the complete 4.3.1 sketch folder, copying private site connection settings into its new Config.h. Verify the firmware string in MQTT. Exercise I10 and I11 individually, then both inactive and both active. Check the source card, timestamp, expiry, disconnected expansion and app resume. Both-high is a feedback conflict indication; it does not prove that the electrical sources are physically paralleled. Neither-high is absence of supply confirmation and does not by itself distinguish changeover, disconnected feedback or loss of power.

Validation covers the truth table, zero/null distinction, invalid/future/stale samples, actual Overview states, French/English labels, phone/tablet/web layouts, polling/Realtime decoding, webhook mask validation, firmware compilation and Android build/signature checks. Physical contact validation remains an owner field test after flashing.
