# Cistern feedback: no voltage means full

Branch `Android_Cistern_Active_Low`, based on `Android_Noir_Orange`. Android **1.26.1 (47)**. No merge.

## Requested behavior and wiring

| Equipment | Expansion terminal | Electrical LOW / no voltage | Electrical HIGH / voltage present |
| --- | --- | --- | --- |
| C1, C2 and C3 (shared signal) | I10 | Full | Empty |
| C4 | I11 | Full | Empty |

The firmware remains **4.6.0-fan-remap**, profile `field-io-v4`. Its `cistern_feedback` mask already reports electrical levels. This update changes the app's interpretation, so no firmware reflash is required. This supersedes earlier cistern documentation that equated electrical 1 with full; the terminal assignments have not changed.

## Data flow

The native Supabase adapter preserves the raw bitmask and derives logical cistern levels once: electrical 0 becomes UI/history 1 (full), electrical 1 becomes UI/history 0 (empty). The generated app payload includes `cistern_input_mode: "low_is_full"`. Both Realtime raw rows and projected REST reads use the same conversion. The browser adapter has the matching conversion in source; this task does not publish a hosted web deployment.

Five-minute history reads convert the saved `equipment_last.cistern_feedback` mask in the same way. Existing database rows are not rewritten and no Supabase schema, retention, ingestion or production changes are made. Historical cistern readings from these field profiles therefore appear under the newly confirmed polarity, including readings recorded before this app release. Chart 1 means full and 0 means empty; the technical signal detail separately shows the actual electrical 0/1.

The conversion is explicit for `field-io-v2`, `field-io-v3` and `field-io-v4`. Version 2 has only three cisterns, so C4 stays unknown. Unprofiled legacy records retain their existing interpretation. Missing, invalid, expired or offline readings stay unknown, including the fourth cistern's fill illustration. A valid electrical zero is distinct from missing telemetry.

Fans, cooling pads, feeding chains, STEG/generator, temperature estimates, silos, production and feed inventory retain their existing behavior. The Noir & Orange layout and native safe-area protection are retained.

## Validation and field acceptance

Automated tests cover all 16 masks for current four-cistern profiles, REST/Realtime equivalence, history conversion without source mutation, unrelated equipment values, missing/invalid feedback and three-cistern/legacy boundaries. Browser UI checks cover all four Status and 3D states, raw signal details, the history chart, stale readings and cloud disconnection. The Android CI runs native adapter tests and existing system-bar tests before compiling and signing the pilot APK.

After installing the named APK, validate I10 LOW/HIGH on the test setup: C1–C3 must change together from full to empty. Validate I11 LOW/HIGH: C4 must change from full to empty. Confirm the 12-hour plots agree and an offline controller shows unknown rather than full. These physical field checks remain for the owner; automated tests do not establish actual wiring correctness.
