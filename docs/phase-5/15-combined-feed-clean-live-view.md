# Fifteen-tonne silos, combined deliveries and the Android live workspace

Branch `Android_Feed_15T_Live3D`, based on `Android_Compact_Visual` (1.24.1). Android **1.25.0 (44)**. No merge.

## Confirmed requirements

Each silo has a capacity of **15 tonnes**, giving **30 tonnes total**. A delivery is entered once in tonnes. It **fills S1 first**, then puts the remainder into S2. A delivery above the available combined capacity is rejected in full; stock is not silently clipped and excess feed is not discarded.

For example, with S1 at 13 t and S2 at 8 t, a 4-t delivery adds 2 t to each, leaving 15 t and 10 t. A later 5-t delivery goes entirely into S2. If only 5 t of room remains, a 5.001-t delivery is rejected.

Capacity is separate from stock: raising the configured capacity from 12.5 t to 15 t preserved the pilot's saved feed quantities. Existing consumption remains **120 g per saved live bird per day, shared equally while both silos have feed, then taken from the remaining silo**. Delivery order does not change this consumption policy. Accounting still runs at 00:02 fixed GMT+1, with delivery operations catching up completed days first.

## Cloud implementation and storage

Migrations `20261225132741_feed_15t_combined_deliveries` and `20261225132917_private_combined_delivery_rpc` are deployed to the existing Supabase project. They set the per-silo default/current capacity to 15,000 kg and add `feed_delivery_batches`. Each batch stores total delivered, the amounts allocated to S1/S2, before/after quantities, actor, timestamp and one request UUID. Child `feed_stock_events` retain the per-silo audit and link back to the batch. These are permanent business records, outside sensor retention.

`public.record_combined_feed_delivery` is a caller-privilege RPC wrapper around a private privileged mutation. The private function checks `auth.uid()` and current owner/admin/manager farm membership. Anonymous and viewer writes are denied; direct authenticated table writes remain revoked. Per-house transaction/advisory locks serialize deliveries with existing stock operations. A UUID retry returns the same receipt; reusing the key with a different amount is rejected. Allocation, receipt and both stock updates are atomic.

For initially unknown quantities, the first combined entry explicitly establishes an opening reference: unknown stocks start at zero before S1-first allocation. Previously known quantities are kept. Nullable before-values in the batch record preserve this distinction. A full/empty reference remains an audited stock action under the ⋯ menu.

`read_feed_inventory` returns delivery policy and recent actual delivery receipts in the existing business refresh. Combined child audit rows are excluded from the receipt list, so one delivery appears once. Historical individual deliveries remain readable. Existing individual-delivery RPCs remain compatible for older APKs and the hosted web dashboard, with a 15-t bound. No hosted-web deployment was made.

The Android client sends one `feed_delivery_combined` operation with total kilograms, house ID and request UUID. There is one visible delivery input, an S1-first allocation preview, a remaining-capacity check and a delivery history with total and split. Browser validation retains the specific capacity message. Pending/offline/viewer controls, successful-input clearing and retry keys remain protected.

## Live workspace and header

The header adds a separate connection icon beside the source and settings. Tap it to open Communication:

- **Green:** cloud session connected and recent validated OPTA telemetry available.
- **Amber:** cloud session connected, waiting for fresh OPTA data (including expired telemetry).
- **Red with slash:** cloud disconnected.

This reflects the app's data path, not merely whether the phone's Wi-Fi radio is enabled. Existing native freshness validation supplies the state; no new polling loop was added. The native system-bar/cutout fix from 1.24.1 remains in place, and the source label is compact enough for 320-pixel phone widths.

The 3D page now uses a short title, a live badge, compact counters and a single camera strip (Front, Top, Free, Reset and Labels). Labels start hidden and can be restored. Front-scene placement is consistent with the home illustration. Selecting equipment keeps its existing state and 12-hour chart, with technical I/O/timestamp details folded away. Feeding matrix, legend and equipment lists remain available through disclosures. Free-3D rotation, zoom, equipment picking, offline/unknown states and history fetching remain available. Selection does not send equipment commands.

## Validation and acceptance

`supabase/tests/combined_feed_delivery.sql` runs isolated fixtures in a transaction and rolls them back. It verifies 15-t defaults, S1-first spillover, full capacity, no partial overflow receipt, UUID retries, key mismatch, initial references, unchanged daily consumption, role denial and grants. It also performs delivery/read calls as the actual `authenticated` database role to exercise invoker/RLS permissions. The earlier feed/accounting/power regression SQL passes with 15-t expectations. Pilot stock was checked unchanged after deployment, with no test receipts left in the live farm. Advisor review found no warning on the new wrapper/table; its elevated implementation is outside the exposed schema.

The Android UI suite covers existing production, cartons, flock age, commands, account flows, 3D and history. New checks exercise live/waiting/offline transitions, stale-data expiry, the generator label, camera/reset/label actions, folded details, selection/history, one receipt, split preview, combined input limits and narrow headers. Native system-bar layout tests remain part of build CI.

Install the named `ElMajd-Automation-1.25.0.apk` over the previous pilot APK. Confirm live status and the connection icon on the phone, inspect an item in each camera view, and check that silo quantities/15-t capacity agree on both phones. Enter deliveries only when recording real delivered feed. No firmware flash is required; OPTA 4.5.0 and its I/O mapping remain the baseline.
