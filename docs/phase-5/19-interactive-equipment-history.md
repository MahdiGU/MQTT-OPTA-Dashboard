# Stock on Accueil and interactive equipment history

Branch `Android_Interactive_History`, based on `Android_Cistern_Active_Low`. Android **1.27.0 (48)**. No merge.

## Accueil

The former daily egg-production metric now displays the latest saved **Stock**, with its saved production date. Zero remains a valid stock. Missing stock shows an unknown value rather than zero. The latest saved date is used even while browsing older production history pages. Flock, laying rate, feed inventory and all production calculations/plots retain their existing meaning.

## Feeding-chain history

Each Alimentation tile opens its row/level's 12-hour sampled history, like fan and cistern tiles. The same data is available in the selected-equipment panel in the 3D view and its history button. F1–F16 are client history keys ordered by row then level; they are not new physical pins.

The existing `telemetry_five_minute.equipment_last.feed_chains` is decoded at read time. For field profiles v1–v4 the sixteen bits represent four levels shared across four rows. Explicit older simulation records use their original three-level-per-row layout; their fourth level stays unknown. Missing masks, invalid masks and unidentified legacy records stay unknown. No history is invented from current live status.

The queries now also read the existing `last_recorded_at` for the selected latest sample. Charts use that measurement time where present and fall back to `bucket_start` for older records. This requires no new table, migration, job or firmware flash. It does not change retention or add cloud polling.

## Chart interactions

A shared chart model and renderer drive both the equipment dialog and selected-equipment panel. All equipment histories support:

- Plus/minus buttons, wheel zoom and two-finger pinch, within the loaded 12-hour window; the minimum visible span is 15 minutes.
- Horizontal dragging, earlier/later controls and reset to the complete 12-hour window.
- Tapping/hovering a point, previous/next sample buttons, and keyboard arrows/Home/End to inspect its value and date/time.
- Previous/next observed change for binary signals. Selecting an off-screen point moves the viewport to it.
- Retaining the chosen zoom when refreshed history arrives; changing equipment resets the range.

Fan, feeding-chain and cooling-pad axes show **ON / OFF**. Cistern and binary silo axes show **Plein / Vide** (Full / Empty in English). Temperature remains numeric in °C and scales to the visible measurements. Time labels use fixed **GMT+1**.

Binary data uses step lines, not interpolated levels. Missing measurements and gaps longer than 7.5 minutes break the line and are not counted as observed changes. A change is reported as observed **between the preceding sample and the changed sample**, not as an exact physical switching timestamp. Five-minute latest-value sampling cannot reveal a brief run/stop that occurs entirely between saved samples. Previous/next change controls do not imply an event log at five-second resolution.

The active-low cistern meaning from 1.26.1 remains in effect: electrical zero means full, electrical one means empty. Chart one/zero are logical states; the technical panel retains the raw electrical signal.

## Validation and field acceptance

Model tests cover range bounds, minimum zoom, panning, refresh preservation, selection reset, detected-change intervals and missing-data gaps. Adapter tests cover all shared-level masks, invalid and legacy records, and sample timestamps. Browser tests exercise touch pinch, dragging, button zoom, point/change inspection, Stock including zero, Status and 3D charts, translations, offline clearing and 320/390/768px layouts. Native tests exercise actual Java history conversion alongside the existing cistern and system-inset tests. Existing app and browser regression suites remain part of validation.

On the phone, verify the last saved Stock/date against Production, open an Alimentation level, pinch/drag its plot and inspect a known run/stop interval. Check ON/OFF for fans and feeding, Plein/Vide for cisterns, and current active-low wiring behavior. Physical phone and live-input field acceptance remain with the owner.

The web build uses the shared history component and decoding as well, but this task does not deploy a new hosted dashboard. Firmware remains **4.6.0-fan-remap** and existing Supabase records remain unchanged.
