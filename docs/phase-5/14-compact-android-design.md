# Compact Android interface — 1.23.0

Branch: `Android_Compact_Visual`, based on `Field_IO_Feed_Inventory` at `a959b56`.
Android version 1.23.0, version code 41. No merge.

## Approved presentation

Implements the owner-approved three-screen mockup with the existing orange, white and charcoal identity. The illustrations and example quantities in the mockup are represented using the app's existing live model and cloud records; no example quantities are shipped as real readings.

- **Home:** removes the repeated “Vue de l’élevage / Accueil” introduction and full supply/connection cards. Keeps a compact temperature estimate, selectable live building, four primary metrics (flock with current age, latest eggs with date, laying rate, feed stock with cover), a compact carton inventory shortcut, and both production and mortality charts. Daily and chicken-age weekly modes remain available.
- **Header/navigation:** five bottom icons with the active tab's label. Accessible names remain on every tab. Supply chip opens Communication; Configuration and Communication remain in the header. All seven original routes remain available. Full supply feedback, last measurement and connection diagnostics are retained in Communication.
- **Status:** fan wall laid out as two horizontal fans, a central 2×2 group, and two horizontal fans. Running blades animate, OFF shutters close, unavailable fans show a question mark. Four IBC cisterns and two individually monitored blue pads share the Water card. Four rows × four feeding levels use animated chain symbols and open the existing 3D detail/history on tap or keyboard. Shared-level feedback remains explicitly identified.
- **Feed:** tap the feed metric for a focused subpage. Two silo illustrations show proportional estimated contents, with total stock, consumption and cover. One delivery form selects S1/S2 and accepts tonnes. The ⋯ menu contains clearly silo-labelled empty-reference actions; stock explanations and the original detailed controls remain under a disclosure. Daily consumption history is retained. This does not add a delivery-history endpoint or invent delivery records.

The logo, architectural/free 3D models, production forms, role permissions, carton management, password workflows, CSV export, notifications and background cloud services are retained. Temperature remains labelled as fan-based estimation, including lower/upper bounds; this redesign does not create a temperature measurement. Unknown/offline feedback is not shown as confirmed OFF or empty.

## Implementation and data flow

`android-compact.js` and `android-compact.css` load inside the Android-only asset block, after the shared presentation. Initialization waits for the feed-inventory module. The web build removes that block; shared web presentation files are unchanged.

The UI reuses existing sensor buttons, native history requests and `ElMajdLive3D.snapshot()` freshness validation. The feed form forwards to the existing feed-inventory handler rather than issuing separate writes: farm scoping, role checks, capacity validation, pending-request locking and idempotent retry keys are retained. Successful delivery clears the new input; logout clears its temporary state and stock illustrations. No polling loop or cloud/database operation was added.

No firmware, Supabase migration, cloud deployment or hosted-web deployment is required. The existing 4.5.0-four-cisterns firmware, field-io-v3 profile, feed accounting and power-only phone push policy remain the baseline. USB/Serial Monitor behavior is unchanged by this Android release.

## Validation and phone acceptance

The UI regression suite covers localization/account flows, production/carton permissions and corrections, native history/paging, source validity and expiry, interactive 3D, and daily/weekly charts. `tests/android-compact.cjs` additionally checks the focused feed page, 2.5-tonne S2 delivery through the original handler, double-submit protection, idempotent retry, invalid quantities, viewer/offline denial, logout clearing, chain keyboard selection and navigation/overflow at 320, 390, 768 and 1100 pixels. Build CI also compiles the existing firmware, builds the debug APK, checks release compilation and verifies the APK signature.

Install the named `ElMajd-Automation-1.23.0.apk` over the existing pilot app. Confirm live readings with your OPTA, history on a fan/pad/cistern, the feed subpage on both phones, and daily/weekly charts with actual farm records. Automated tests use a mocked native bridge; they do not send physical commands, create production or stock entries in the live farm, or replace device acceptance.
