# Four cisterns, feed inventory and power-change notifications

Branch: `Field_IO_Feed_Inventory`, based on `Field_IO_Temperature_Estimate`. No merge.
Delivery: Android 1.22.0 (40), firmware 4.5.0-four-cisterns, payload `field-io-v3`.

## Approved wiring revision

- Expansion I10 confirms the shared full/empty status of **C1, C2 and C3**.
- Expansion I11 confirms **C4**. Four selectable IBC models appear in Overview, architectural view, free 3D and Status. C4 has a five-minute/latest-value history series; older three-cistern samples remain unknown for C4.
- Expansion **I1 = V5**, **I4 = V6**. The remaining fan assignments stay V1/I2, V2+V3/I7, V4/I5, V7/I6 and V8/I3.
- Left pad remains expansion I9, right pad I8. STEG/main I2, generator/main I3 and four shared feeding levels/main I4–I7 are unchanged.
- Analog temperature sampling remains disabled. Seven independent fan stages determine the labelled temperature estimate; V2/V3 count once. Default first stage 20 °C; increment 0.8 °C. No active stage and saturation remain bounds, not exact measurements.

## Feed inventory

Confirmed capacity is **25 tonnes total: 12.5 tonnes per silo**. The cloud records deliveries to each silo in kilograms, entered in tonnes in the app. Deliveries add to the current estimate; they do not reset it to full. First entry establishes the opening quantity when that silo has no reference. The user can declare a silo empty. Saving temperature or other configuration cannot reset stock. Over-capacity additions are rejected and repeated delivery requests are idempotent.

Existing explicitly saved manual full/empty states seed an opening stock on migration: full = 12,500 kg, empty = 0, unconfigured = unknown. No past consumption is invented. Both silo references must be known before daily deductions start; the UI explains this. A silo left unknown can be initialized by entering its opening quantity or declaring it empty.

Daily demand is **saved flock × 0.120 kg**. Consumption is shared equally while both silos have stock. If one runs out, the other supplies the remaining demand. Estimates are clamped at zero; unmet estimated demand is recorded as a shortfall without generating an alert. No level/weight measurement is claimed.

A Supabase database job runs at **00:02 fixed GMT+1** (23:02 UTC). It processes completed calendar days, stores the flock count, demand, consumed quantity and remaining stock, and cannot charge a day twice. Delivery operations first catch up any missed daily charges. There is no intraday proration: a delivery day is charged at the next midnight. The daily flock comes from saved flock/production records, adjusted for later dated movements and mortality. Already-posted consumption snapshots are retained when historical production is later corrected; they are estimates based on the saved information available when posted.

`feed_stock_state`, append-only `feed_stock_events` and `feed_daily_usage` are persistent business records, separate from sensor retention. Farm members can read their farm's stock; owner/admin/manager writes use authenticated, farm-scoped RPCs and save actor/request identifiers. Anonymous/nonmember writes are denied. Client direct writes are revoked. Both phones read the same cloud stock. Normal business refresh synchronizes changes; no high-frequency stock polling was added.

The UI provides total tonnes, kg/day, projected days of cover, delivery inputs, per-silo percentages and daily usage. Architectural and free-3D silo windows show proportional estimated contents. Unknown and offline data are distinguished. Production, mortality, packaging and flock screens remain available.

## Only power changes generate equipment alerts

All temperature, cooling, cistern, silo, sensor-fault and controller-offline alert generation is disabled. Existing historical events are preserved and closed with an administrative reason; pending old deliveries are cancelled. The Android temperature fallback is no longer invoked, the temperature banner/settings are hidden, and the new push receiver rejects old equipment-alert codes.

The only automatic alerts are confirmed **STEG → generator** and **generator → STEG**, delivered through **phone push only**. Gmail alarm fallback is disabled, including pending alarm emails. Gmail account recovery remains available.

The first confirmed source establishes a baseline silently. A change needs two consecutive agreeing fresh samples spanning at least five seconds. Neither-source, both-source, missing and replayed/stale readings do not generate a change alert. The last confirmed source is retained across the temporary gap. Each confirmed transition creates one history event and one push intention per authorized recipient; it does not produce periodic reminders. Returning to the previous source creates a new transition event. Existing FCM deduplication, membership checks and delivery retries remain active.

## Suggested main-OPTA LEDs — proposal only

| LED | Suggested use |
| --- | --- |
| L0 | STEG supply confirmed |
| L1 | Generator supply confirmed |
| L2 | MQTT connected; blink during reconnection |
| L3 | Expansion communication healthy; blink when unavailable |

These LEDs can be controlled independently of the main relays. This assignment is a proposal; current LED/relay commands have not been replaced with automatic LED ownership. The AFX00005's output LEDs still follow its relays.

## Delivery and acceptance

Install Android 1.22.0, flash the complete 4.5.0 folder with private WiFi/MQTT connection values copied into its new Config.h, and confirm firmware/profile in Communication. Do not replace the entire Config.h with an older version. Supabase migrations and Edge Functions support the new profile while retaining older history interpretations.

Automated checks cover every expansion input, shared cistern bits, the V5/V6 swap, real Opta compilation, transactional feed accounting/delivery authorization/retries/capacity, power baseline/debounce/change deduplication, four-cistern UI/history, proportional silo fills, delivery forms and 320/390/768 px layouts. Database test transactions roll back and do not send real notifications. Field wiring, phone installation and real STEG/generator transitions remain acceptance checks.
