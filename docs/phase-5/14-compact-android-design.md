# Compact Android interface — 1.24.1

Branch: `Android_Compact_Visual`, based on `Field_IO_Feed_Inventory` at `a959b56`.
Android version 1.24.1, version code 43. No merge.

## Phone status-bar correction — 1.24.1

The native Activity previously placed the WebView directly in the window, without consuming system-bar or cutout insets. Target SDK 35 makes this overlap visible on Android 15's enforced edge-to-edge layout: the logo, supply chip and settings could occupy the phone's status-bar area. The previous browser-only screenshots did not include native system bars.

`SystemBarLayout` now wraps the complete WebView in a native FrameLayout. Insets reserve the greatest obstruction on each edge (status/caption/navigation bars, camera cutouts and the keyboard), with API 26–29 compatibility. Padding is replaced on every inset update, including rotation and keyboard dismissal; it never accumulates. The wrapper consumes those insets so WebView/CSS cannot apply the same safe area twice. System bars remain visible with dark icons on a light background. The approved HTML/CSS layout is unchanged.

Seven Robolectric native layout tests check API 35 status/navigation bars, taller cutouts without double padding, landscape side cutouts, keyboard open/close, zero-inset devices, Android 10 cutouts and Android 8 system bars. They use a plain Activity/View and never start the farm's foreground service or connect to cloud/MQTT. CI runs these tests before packaging and retains their report. Physical phone confirmation remains necessary after installation.

The initial native build was blocked by HTTP 429 responses while downloading existing Gradle-plugin dependencies from Maven Central, before tests started. Builds now try the Google-hosted Maven Central mirror before the canonical Central fallback; Robolectric's SDK download uses the same mirror. Dependency versions remain pinned, and Gradle concurrency is limited to two workers.

## Correction to match the approved mockup

Version 1.23.0 retained too much of the previous screen composition. Version 1.24.0 implements the mockup's visible structure: a white/orange header wordmark and gear, smaller temperature pill, wider building composition, two rows of compact metrics with an age/date/cover chip and a labelled percentage ring, and a combined orange production-rate line / grey mortality bar chart. The supply chip provides direct access to Communication. The carton shortcut is retained below the chart.

Status uses shaded metallic fan, IBC, pad and silo illustrations rather than flat rectangles. The pitched ventilation wall retains 2 + 2×2 + 2 positions, OFF shutters, animated running rotors and distinct unknown states. The 4×4 feeding matrix shows green ticks, grey stopped dashes and unknown marks. Individual history interactions remain on the existing native buttons and shared-level feedback remains in accessible descriptions.

The feed page puts two shaded silo illustrations on the left of a large estimated total. Consumption and cover share one horizontal footer. Delivery is a separate card with S1/S2 selection, tonnes and Add, followed by actual recorded consumption history. The header contains the Back action and wordmark. No delivery records are fabricated to imitate the mockup's example history.

The combined chart shows the last seven calendar days ending at the latest saved production record, retaining missing-day gaps. Its weekly mode uses the existing chicken-age calendar, average recorded production rate and total weekly mortality. Mortality remains a **number of birds**, not the illustrative percentage shown in the concept image. Both series have separate axes and accessible values. The original expanded daily/weekly charts, egg-count mode and data table remain under “Analyse détaillée”. No storage or production calculation was changed.

The approved header wordmark is a local SVG; the owner's previous login/launcher branding remains available. `android-mockup-art.js`, `android-mockup.js` and `android-mockup.css` are Android-only assets inside the existing exclusion block. All illustration states use the existing validated snapshot and stock values. No additional cloud requests or timers were added.

## Approved presentation

Implements the owner-approved three-screen mockup with the existing orange, white and charcoal identity. The illustrations and example quantities in the mockup are represented using the app's existing live model and cloud records; no example quantities are shipped as real readings.

- **Home:** removes the repeated “Vue de l’élevage / Accueil” introduction and full supply/connection cards. Keeps a compact temperature estimate, selectable live building, four primary metrics (flock with current age, latest eggs with date, laying rate, feed stock with cover), a compact carton inventory shortcut, and both production and mortality charts. Daily and chicken-age weekly modes remain available.
- **Header/navigation:** five bottom icons with the active tab's label. Accessible names remain on every tab. Supply chip opens Communication; Configuration and Communication remain in the header. All seven original routes remain available. Full supply feedback, last measurement and connection diagnostics are retained in Communication.
- **Status:** fan wall laid out as two horizontal fans, a central 2×2 group, and two horizontal fans. Running blades animate, OFF shutters close, unavailable fans show a question mark. Four IBC cisterns and two individually monitored blue pads share the Water card. Four rows × four feeding levels use animated chain symbols and open the existing 3D detail/history on tap or keyboard. Shared-level feedback remains explicitly identified.
- **Feed:** tap the feed metric for a focused subpage. Two silo illustrations show proportional estimated contents, with total stock, consumption and cover. One delivery form selects S1/S2 and accepts tonnes. The ⋯ menu contains clearly silo-labelled empty-reference actions; stock explanations and the original detailed controls remain under a disclosure. Daily consumption history is retained. This does not add a delivery-history endpoint or invent delivery records.

The architectural/free 3D interactions, production forms, role permissions, carton management, password workflows, CSV export, notifications and background cloud services are retained. Temperature remains labelled as fan-based estimation, including lower/upper bounds; this redesign does not create a temperature measurement. Unknown/offline feedback is not shown as confirmed OFF or empty.

## Implementation and data flow

`android-compact.js` and `android-compact.css` load inside the Android-only asset block, after the shared presentation. Initialization waits for the feed-inventory module. The web build removes that block; shared web presentation files are unchanged.

The UI reuses existing sensor buttons, native history requests and `ElMajdLive3D.snapshot()` freshness validation. The feed form forwards to the existing feed-inventory handler rather than issuing separate writes: farm scoping, role checks, capacity validation, pending-request locking and idempotent retry keys are retained. Successful delivery clears the new input; logout clears its temporary state and stock illustrations. No polling loop or cloud/database operation was added.

No firmware, Supabase migration, cloud deployment or hosted-web deployment is required. The existing 4.5.0-four-cisterns firmware, field-io-v3 profile, feed accounting and power-only phone push policy remain the baseline. USB/Serial Monitor behavior is unchanged by this Android release.

## Validation and phone acceptance

The UI regression suite covers localization/account flows, production/carton permissions and corrections, native history/paging, source validity and expiry, interactive 3D, and daily/weekly charts. `tests/android-compact.cjs` additionally checks the focused feed page, 2.5-tonne S2 delivery through the original handler, double-submit protection, idempotent retry, invalid quantities, viewer/offline denial, logout clearing, chain keyboard selection and navigation/overflow at 320, 390, 768 and 1100 pixels. Build CI also compiles the existing firmware, builds the debug APK, checks release compilation and verifies the APK signature.

Install the named `ElMajd-Automation-1.24.1.apk` over the existing pilot app. Check that the header stays below the phone's status bar on Overview, Status and Feed, including landscape rotation, and that the bottom tabs/inputs stay clear of system navigation/the keyboard. Confirm live readings with your OPTA, history on a fan/pad/cistern, the feed subpage on both phones, and daily/weekly charts with actual farm records. Automated tests use a mocked native bridge; they do not send physical commands, create production or stock entries in the live farm, or replace device acceptance. Version 1.24.0 tests additionally enforce the two-row metric layout, combined chart and all three Status panels above navigation at 390×844, the side-by-side feed composition, horizontal consumption/cover footer, combined-chart weekly totals and keyboard values. A three-screen preview is captured from the executed interface using example data.
