# Field wiring and ventilation temperature estimate

Approved mapping: 21 December 2026. Branch: `Field_IO_Temperature_Estimate`.
Delivery target: Android 1.21.0 (39), firmware 4.4.0-field-io, payload profile `field-io-v2`.

## Wiring

| Equipment | Board | Terminal | Meaning of HIGH |
| --- | --- | --- | --- |
| V1 | AFX00005 expansion | I2 | Running feedback |
| V2 + V3 | Expansion | I7, shared | Shared running feedback; one temperature stage |
| V4 | Expansion | I5 | Running feedback |
| V5 | Expansion | I4 | Running feedback |
| V6 | Expansion | I1 | Running feedback |
| V7 | Expansion | I6 | Running feedback |
| V8 | Expansion | I3 | Running feedback |
| Right cooling pad | Expansion | I8 | Cooling feedback |
| Left cooling pad | Expansion | I9 | Cooling feedback |
| Cisterns 1 + 2 | Expansion | I10, shared | Both displayed full; individual levels cannot be distinguished |
| Cistern 3 | Expansion | I11 | Full |
| STEG | Main OPTA WiFi | I2 | STEG supplies the farm |
| Generator | Main OPTA WiFi | I3 | Generator supplies the farm |
| Feeding level 1 | Main | I4 | Level 1 running across all four rows |
| Feeding level 2 | Main | I5 | Level 2 running across all four rows |
| Feeding level 3 | Main | I6 | Level 3 running across all four rows |
| Feeding level 4 | Main | I7 | Level 4 running across all four rows |

Main I1/I8 and expansion I12–I16 are spare digital inputs. All 16 expansion inputs are read digitally in one bank transaction. Main I1 is configured as an unused digital input; there is no `analogRead` or ADC initialization. D0–D3 relay commands and LED commands are retained. Expansion relay outputs are not newly controlled.

There are now **four rows × four levels = 16 illustrated chains**. Four physical level signals are shared across the rows; they cannot diagnose an individual row. Simulation is removed from the new firmware. The two silo states are manual, saved as full/empty/unknown in Configuration, and visibly labelled manual.

## Temperature estimate

The firmware publishes fan feedback and an empty analog-temperature object. Supabase computes the estimate once per incoming sample using the house's shared configuration:

`estimated °C = first-stage threshold + (active independent stages − 1) × 0.8`

V2/V3 count once, so eight fan symbols represent seven independent stages. Default first-stage threshold is 20.0 °C. One stage gives 20.0 °C; two stages give 20.8 °C; three give 21.6 °C. Seven gives 24.8 °C at the default setting.

With zero stages, the numeric temperature is null and the UI shows `< 20 °C` as an inference. With all seven, the UI shows `≥ 24.8 °C` and explains saturation. Neither condition is an independent temperature measurement. Stale feedback, a missing expansion, or contradictory V2/V3 bits produce unknown temperature. A stopped/failed fan, manual switching or controller hysteresis can invalidate the inference. The application does not validate a fan activation sequence beyond counting active independent stages.

The configurable first-stage threshold describes the external controller's setting; saving it in the app **does not change the external fan controller**. The 0.8 °C increment is fixed. Owners/admins/managers can save the threshold and silo states; viewers cannot. Writes check farm membership and create an audit entry.

### Alarm limitations

The alarm evaluator receives the normalized estimate with `temperature_source: fan_estimate` in event details. An all-off state is not reported as a disconnected PT100 sensor; a missing expansion still marks feedback unavailable. The existing warning/critical settings are not silently lowered. A 30 °C alarm cannot be reached by a default estimate whose highest stage starts at 24.8 °C. With every stage active, the actual temperature may be substantially higher. This method cannot replace an independent high-temperature sensor/alarm.

Cooling alarm feedback now uses both expansion pads, not main I7 (which is feeding level 4). Cistern alarms use the shared expansion levels. Silo alarms reflect the manually saved state, rather than a physical level sensor.

## Payload, storage and history

- MQTT topic, five-second interval, QoS 0 and retain off stay as configured.
- `fan_feedback`: eight display bits V1–V8; V2/V3 bits agree.
- `cooling_pads`: bit 0 left (I9), bit 1 right (I8).
- `cistern_feedback`: C1/C2/C3 bits, with C1/C2 shared.
- `power_sources`: bit 0 STEG/main I2, bit 1 generator/main I3; independent of expansion connectivity.
- `feed_chains`: 16 bits in row-major order; the same four-bit level pattern appears in all rows. `feed_chains_mode` is `shared_levels`.
- `raw_payload.inputs` preserves the original physical main inputs. Normalized database I2–I6 columns continue to represent logical cistern/silo states, so existing history charts keep their meaning across wiring revisions.
- `temperature_estimate` stores the applied threshold, increment, active stages and saturation/below-threshold flags with each sample. Later setting changes do not rewrite saved history. Buffered samples use the configuration active at ingestion.
- Five-minute history keeps the latest source-time sample and its wiring/estimate metadata. Legacy fan history uses the former V7/V8 mapping; new history uses the eight canonical display bits. No synthetic backfill is created.
- Raw sensor retention remains seven days; five-minute retention remains thirty days. Production records are unaffected.

## Deployment and acceptance

Supabase migration `20261221103606_field_io_temperature_estimate` and ingestion function v14 are deployed. The database normalizer is gated on the new profile, preserving legacy ingestion until reflashing.

1. Install Android 1.21.0 using the pilot signing identity.
2. Flash the **entire** firmware folder from the 4.4.0 package. Copy only your private WiFi/MQTT connection settings into the new Config.h; do not replace it with an older header.
3. Confirm Communication reports firmware 4.4.0 and fresh data.
4. In Configuration, enter the physical controller's first-stage threshold and the two manual silo states.
5. Test each contact against the table, including shared V2/V3 and C1/C2, left/right pad reversal, power contacts with the expansion disconnected, and all four feeding levels.
6. Check 12-hour plots as new samples accumulate. Old records retain their original source/mapping.

Automated checks cover the real firmware I/O/codec modules, an Opta board compilation, database estimate normalization without sending fabricated telemetry, authorization boundaries, shared settings, stale feedback, 16-chain views, and the existing production/chart flows. Field electrical validation and phone installation remain acceptance steps.
