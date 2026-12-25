# Revised fan feedback wiring

Branch `Opta_Fan_Mapping_V2_V5`, based on `Android_Feed_15T_Live3D`. Firmware **4.6.0-fan-remap**, payload profile **field-io-v4**, Android **1.25.1 (45)**. No merge.

This supersedes the fan assignments in earlier wiring addenda. All terminals below belong to the AFX00005 expansion in slot 0. High means running feedback; low means stopped feedback.

| Terminal | Fan |
| --- | --- |
| I1 | V4 |
| I2 | V1 |
| I3 | V8 |
| I4 | V3 |
| I5 | V6 |
| I6 | V7 |
| I7 | V2 + V5, shared signal |

V2 and V5 cannot be distinguished through their shared input. The firmware duplicates I7 into logical fan bits V2 and V5. The `FAN_INPUTS` array is zero-based, ordered V1 through V8: `{1,6,3,0,6,4,5,2}`. Digital reads, MQTT cadence, commands, relay behavior and connection settings otherwise retain their previous behavior.

Pads remain right/I8 and left/I9; C1–C3 share I10 and C4 uses I11. Main OPTA power inputs and the four shared feeding-level inputs are unchanged. Feed stock remains 15 tonnes per silo, combined S1-first deliveries, and equal daily draw.

## Cloud and app compatibility

Migration `20261225141349_fan_mapping_v2_v5` is deployed. Normalization recognizes the new profile, requires V2/V5 bits to agree and counts their signal once when estimating temperature. Seven independent stages remain; the saved first-stage threshold and 0.8 °C increment remain unchanged. This is still an estimate, not a temperature measurement or a controller setting.

Old `field-io-v2`/`field-io-v3` frames retain their old shared V2/V3 validation and stage counting. New and old five-minute history keeps logical V1–V8 bits, without relabelling or rewriting saved measurements. The power-change trigger accepts the new profile, preserving phone notifications on confirmed STEG/generator changeovers. No other equipment alerts are enabled by this change.

Android and browser source readers accept the new profile for live fan bits, fourth-cistern feedback and history. Equipment labels and shared-pair descriptions follow the received profile, so the old controller is still identified with its old wiring before flashing. Install the new APK before using the new firmware: older APKs do not fully recognize `field-io-v4`.

## Verification and installation

The firmware I/O harness checks each of all 16 expansion terminals, including I7 setting exactly V2/V5, all-high inputs, failed expansion reads, unchanged main-board feedback and the encoded profile/version. Cloud read-only tests cover all 256 fan masks for each of three profiles, invalid/missing input, stage estimates, other I/O and private function grants. They insert no real telemetry and send no notifications. App tests cover new and legacy labels, individual V3 feedback and shared V2/V5 feedback. Browser history tests include V2/V5 and C4 in the new profile.

Use all files in `firmware/opta_mqtt_control_v4_0_phase1` together. Keep that folder name so Arduino IDE opens its matching `.ino`. Copy only the private Wi-Fi/MQTT values into the new `Config.h`; do not overwrite the new header with an older one. Public source archives contain placeholders. Board/library versions remain those in the firmware README.

Flash the firmware and check that Communication reports `4.6.0-fan-remap`. With the equipment safely in its test state, compare each input against the table; I7 must update both V2 and V5 while V3 follows I4 independently. Check fresh readings and the next five-minute history point, pads/C4, and the source indicator. Installation and physical wiring verification require the owner's OPTA and phone; automated compilation cannot verify the connected equipment.
