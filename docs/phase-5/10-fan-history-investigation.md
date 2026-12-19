# Fan feedback and 12-hour history investigation

19 December 2026. Branch `Fix_Fan_History_Refresh`, based on the delivered 1.19.0 branch. Android 1.19.1 / version code 37. No merge.

## Findings

Live `device_latest` at 09:11 UTC reported `4.1.0-feed-chains`, with a measurement approximately three seconds old. It contained no `fan_feedback`, `cooling_pads` or simulation-mode field. EMQX-to-Supabase delivery was working. The controller still needed the complete 4.2.0 firmware update supplied on 10 December; its input mapping is implemented in the headers/CPP files as well as the sketch.

Supabase had 12 five-minute sensor buckets in the preceding 24 hours at that check, starting 08:15 UTC (09:15 fixed GMT+1), with zero fan/pad feedback samples. The application cannot reconstruct unmeasured fan states or fill a twelve-hour history for a period without measurements. Relay/LED states must not be substituted for physical fan feedback.

There was also a real application omission: native history was requested only through a history-popup action. The 3D embedded chart could therefore remain empty after sign-in, and the application did not refresh that chart periodically while it remained open.

## Changes

- Request history when the 3D page becomes visible, without requiring a popup. Popup, route and resume requests are coalesced; opening a dialog retains already loaded samples while refreshing.
- Refresh displayed sensor history every five minutes, retry failures no faster than once a minute, and refresh on resume. Background, unrelated screens and signed-out views do not poll. Logout clears the cached history.
- Native sensor queries fetch the actual twelve-hour window rather than an unused additional twelve hours.
- Status and 3D display a clear firmware requirement when telemetry identifies a release older than 4.2.0. A missing expansion on current firmware is kept distinct from an outdated firmware version.
- Existing live feedback mapping, independent pads, source-time five-minute buckets, retention and production records remain intact. No database deployment or restart is required for this app fix.

## Field acceptance

Install 1.19.1 and flash the entire supplied 4.2.0 sketch folder, preserving the private site configuration. Verify the serial startup/MQTT firmware field reads `4.2.0-fans-pads`. Exercise I1–I6 individually, I7 for shared V7/V8, I8 for the left pad and I9 for the right pad. Verify initial chart loading by entering 3D immediately after sign-in, then leave it visible across a five-minute refresh and check resume from background. Historical fan samples begin only after compatible firmware publishes them.
