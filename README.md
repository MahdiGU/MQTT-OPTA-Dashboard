# MQTT OPTA Dashboard

MQTT monitoring and control dashboards for an Arduino Opta, with both browser and Android versions. The project progressed from a general-purpose I/O dashboard into the **ElMajd Automation** poultry monitoring app.

Current system specification: [v0.6 PDF](docs/specification/ElMAJD_Automation_System_Specification_v0.6.pdf), issued 07 November 2026, with [editable sources and revision notes](docs/specification/README.md). It includes the Android 1.13.1 live 3D model, corrected fan layout, feed chains and shared blue cooling pads, alongside the Opta/cloud requirements and pending acceptance.

## Branch guide

`Opta_Connection_Auto_Reset` builds **Opta 4.7.0-connection-recovery** on top of `Android_Interactive_History`. Wi-Fi and MQTT retries continue; ten continuous minutes without usable Wi-Fi/IP plus an MQTT connection cause a main-OPTA software reset. Recovery cancels the timer. I/O mapping and cloud payload profile remain unchanged; Android 1.27.0 remains compatible. See the [reset behavior, tests and commissioning notes](docs/phase-1/connection-auto-reset-4.7.0.md). No merge performed.

`Android_Interactive_History` builds **Android 1.27.0 (48)**: Accueil shows latest saved Stock instead of daily egg production; feeding-chain history opens from the equipment tiles; equipment plots support pinch/wheel/button zoom, drag/pan, sample inspection and observed-change navigation. Binary axes show ON/OFF or Plein/Vide. Existing five-minute samples and their measurement timestamps are reused. See the [behavior and validation notes](docs/phase-5/19-interactive-equipment-history.md). No merge performed.

`Android_Cistern_Active_Low` builds **Android 1.26.1 (47)**: all four cisterns now show **no voltage = full / voltage present = empty**, including the live views and 12-hour history. C1–C3 still share extension I10; C4 uses I11. Raw electrical records remain unchanged, and missing/stale readings stay unknown. No firmware reflash or Supabase migration is needed. See the [polarity and validation notes](docs/phase-5/18-cistern-active-low.md). No merge performed.

`Android_Noir_Orange` builds **Android 1.26.0 (46)** with the approved dark-header/orange design, the original Effectif/Œufs/Ponte/Aliment home metrics, category-based settings and compact production cards. Native status-bar/cutout/keyboard protection remains in place with matching dark status color. See the [design and validation notes](docs/phase-5/17-android-noir-orange.md). No merge performed.

`Opta_Fan_Mapping_V2_V5` builds **Android 1.25.1 (45)** and **Opta 4.6.0-fan-remap** for revised expansion fan inputs, with V2/V5 sharing I7 and V3 on I4. Supabase supports old and new profiles, preserving historical values and the seven-stage temperature estimate. See the [mapping and commissioning addendum](docs/phase-5/16-fan-mapping-v2-v5.md). No merge performed.

`Android_Feed_15T_Live3D` builds **Android 1.25.0 (44)**: 15 t per silo, one combined delivery filling S1 before S2, shared receipts/allocation preview, a cleaner live 3D workspace and a header connection indicator. The Supabase capacity/atomic-delivery migrations are deployed; saved stock and equal-share daily consumption are preserved. See the [requirements, architecture and validation notes](docs/phase-5/15-combined-feed-clean-live-view.md). No merge performed.

`Android_Compact_Visual` builds **Android 1.24.1 (43)** with the approved mockup composition and a native safe-area fix that keeps the header below phone status bars/camera cutouts and the bottom tabs above system navigation. It retains the white/orange wordmark, compact metrics, combined production/mortality chart, shaded equipment and split silo/stock feed page. Existing cloud workflows, histories and expanded daily/weekly charts remain available. See the [design, validation and acceptance notes](docs/phase-5/14-compact-android-design.md). Firmware and hosted web are unchanged. No merge performed.

`Field_IO_Feed_Inventory` builds **Android 1.22.0 (40)** and **Opta 4.5.0-four-cisterns**: four cisterns (C1–C3/I10, C4/I11), revised V5/I1 and V6/I4 feedback, cloud feed deliveries and daily consumption at 120 g per hen, proportional silo contents, and phone-only STEG/generator change notifications. See the [wiring, accounting rules, LED proposal and acceptance notes](docs/phase-5/13-feed-inventory-power-only-four-cisterns.md). No merge performed.

`Field_IO_Temperature_Estimate` builds **Android 1.21.0 (39)** and **Opta 4.4.0-field-io** for the revised field wiring, shared V2/V3 and cistern feedback, four feeding levels across four rows, main-board power feedback, manual cloud silo states and configurable fan-based temperature estimation. See the [wiring/specification addendum and deployment checks](docs/phase-5/12-field-io-estimated-temperature.md). Supabase keeps the wiring and temperature source with new sensor history. No merge performed.

`Android_Flock_Age_Pads` builds **Android 1.18.0 (35)** with the approved medium-size cooling pads, feed-silo labels, current flock age and synchronized daily/weekly charts grouped by chicken age. It retains native services and the existing pilot signing identity. See [delivery and validation notes](docs/phase-5/08-age-pads-android.md). No merge performed.

`Android_Orange_Live_Design` builds **Android 1.17.0 (34)** with the owner's orange/charcoal identity, matching live building views in Overview and 3D, inline sensor history, chain matrix, improved Production and native CSV export. Existing native cloud/background/notification services and pilot signing identity are retained. See [Android delivery and acceptance notes](docs/phase-5/07-orange-live-android.md). No merge performed.

`Web_3D_Live_Workspace` extends the orange-logo web design with a larger live architectural scene, front/top/free views, selectable equipment and inline 12-hour sensor history, a twelve-chain feedback matrix and clear binary silo/cistern states. See [live workspace notes](web/README.md). Android, firmware and cloud storage are unchanged; no merge was performed.

`Web_Orange_Logo_Design` refreshes the web dashboard around the owner's orange, white and charcoal ElMAJD Automation logo. It includes the original wordmark, a charcoal sidebar, lighter content panels, orange actions/charts and more readable desktop/mobile screens. See [web branding notes](web/README.md). No merge has been made.

`Web_FLOW_Dashboard` provides the browser version of FLOW with the existing Supabase farm login, live equipment/3D views, shared production, alarms and authenticated commands. It adds a desktop sidebar and mobile layout. See [web setup, architecture and verification](web/README.md). The Android branch remains unmerged and unchanged.

`Android_FLOW_Design` builds Android **1.16.0** with the approved FLOW interface: five bottom tabs, header access to Configuration/Communication, the Orbit architectural live view plus the rotatable 3D view, a new logo/launcher icon, and real daily/weekly production and mortality charts. See [implementation and test notes](docs/phase-5/06-flow-android.md). No merge has been made.

`Android_Three_Designs` builds Android 1.15.0 with three selectable interfaces, Émeraude, Atelier and Argile, based on the 1.14.1 app. Use the palette button, Configuration or the login page to choose a design. See [the design guide](docs/phase-5/05-three-app-designs.md).

| Branch | Type | Purpose and features | Recommended use |
| --- | --- | --- | --- |
| `Android_FLOW_Design` | Android 1.16.0 | Approved FLOW design; local fonts/logo, five bottom tabs and two header routes, live architectural overlays with Free 3D mode, visible silo fill, closed OFF fan shutters, 12-hour sensor charts, daily/weekly production and mortality charts. Existing native/cloud functionality retained. | New pilot design for phone acceptance; unmerged. See [FLOW notes](docs/phase-5/06-flow-android.md). |
| `main` | Web dashboard | General MQTT I/O monitor. Displays relay outputs D0–D3, front-panel LEDs L0–L3, analog input I1, and digital inputs I2–I8. The broker WebSocket and MQTT topics can be configured in the page. Publishes plain-text commands with QoS 0 and retain disabled. | Use as the stable generic Opta web dashboard. |
| `Dashboard_Dev` | Web development baseline | Development branch created from the generic dashboard. It currently points to the same revision as `main`, so there are no functional differences at present. | Use as the baseline for future generic dashboard experiments without changing `main`. |
| `Poultry_Demo` | Poultry web dashboard | Light, responsive poultry-farm presentation. I1 displays voltage and temperature; I2–I4 are animated water cisterns; I5–I6 are animated alveole feed silos. A value of `0` displays an empty vessel and `1` displays a full vessel. | Use for a browser-based poultry demonstration or wall display. |
| `Poultry_Demo_Arduino` | Basic Android app | First **ElMajd Automation** APK. Adds the app icon, username/password login, predefined broker/topics, compact mobile cards, 12-hour charts, controls, and temperature notifications. MQTT still runs in the WebView, so closing the app stops data reception. | Keep as the original Android prototype. For normal installation, use the background branch instead. |
| `Poultry_Demo_Android_Background` | Android app with native background monitoring | Extends `Poultry_Demo_Arduino` with a native foreground MQTT service, automatic reconnection, restart after reboot, encrypted saved credentials, SQLite history, and native high-temperature notifications. Commands remain plain text with QoS 0 and retain disabled. | **Recommended Android branch.** Use when monitoring must continue with the screen locked or the app UI closed. |
| `Poultry_Demo_Supabase` | Android app with shared cloud storage | Extends the background-monitoring app with Supabase authentication, permanent shared production records, five-minute telemetry snapshots, and shared 12-hour charts. MQTT continues to handle live monitoring and commands. | **Recommended multi-phone branch.** Use when several phones must see the same farm history and production data. |
| `Supabase_MQTT_Bridge` | Cloud-bridge development branch | Starts the migration to a Supabase-only Android connection. Adds secure EMQX webhook ingestion, live device state, five-minute server-side telemetry sampling, an audited command function, and EMQX HTTP publishing with fixed QoS 0/retain off. The Android cutover is intentionally deferred until the live bridge is configured and tested. | Use to configure and validate the new backend architecture without interrupting the current app. |
| `Android_Supabase_Cutover` | Supabase-only Android milestone | Removes phone-side MQTT credentials and the Paho MQTT client. Version 1.7 signs in only with Supabase, polls `device_latest` every five seconds, reads cloud history and production data, and sends plain commands through the authenticated `send-mqtt-command` Edge Function. | Use to test the new phone architecture. Firebase server push and Supabase Realtime are the next migration stages. |
| `Android_Supabase_Realtime` | Realtime Android milestone | Version 1.8 replaces five-second polling with a farm-scoped authenticated Supabase Realtime subscription. Version 1.8.1 adds an animated cooling-pad status on input I7 with shared 12-hour cloud history. Version 1.8.2 fixes the WebSocket handshake credential flow and adds visible Realtime diagnostics. Version 1.8.3 subscribes to production changes, restores cached production/configuration, and reconciles dashboard data every five minutes. Version 1.8.4 persists and restores the authenticated cloud state so production entry remains enabled after reopening the app. It renews the channel token and reconnects with backoff. | **Recommended Supabase-only test branch.** Use it to validate near-instant telemetry and shared production updates while preserving the tested 1.7 polling branch. |
| `Phase_0_Baseline` | Engineering baseline | Pilot scope, alarm policy, acceptance criteria, governance/RACI, risk register and change control. | Use as the approved planning and audit baseline. |
| `Phase_1_Opta_Firmware` | Opta firmware phase | Modular v4.0 firmware with versioned identity, UTC source time, boot/sequence identity and a 120-frame RAM replay buffer. | Use for installed-controller field validation. |
| `Phase_2_Cloud_Ingestion` | Cloud ingestion phase | Registers the pilot controller and topics, validates EMQX webhooks, stores raw replay-safe telemetry, protects current state from delayed frames and maintains five-minute aggregates. | Use for Phase 2 cloud and replay testing; not yet an accepted M2 release. |
| `Phase_3_Alarm_Notifications` | Server alarm phase | Adds the approved alarm engine, fresh-device offline detection, event/audit history, acknowledgement, threshold configuration and delivery queue. | Backend deployed; Firebase/Gmail sending and client alarm center remain pending. See `docs/phase-3`. |
| `Phase_4_Production_Packaging` | Production backend | Audited historical corrections, owner-only deletion, dependent flock/production recalculation, carton receipts and consumption. | Backend tests passed; business field acceptance remains open. See `docs/phase-4`. |
| `Phase_5_Android_App` | Android 1.9.0 | Historical production edits, carton stock/receipts, shared alarm list/acknowledgement, thresholds, role-aware controls and 24-hour aggregate charts. | Pilot testing; FCM delivery and full French localization remain pending. See `docs/phase-5`. |
| `Phase_5_App_Refinements` | Android 1.9.1 | Dedicated Alarms tab; Overview flock, performance and interactive carton tray; opening-stock reference; audited carton corrections/deletion; manager access. | Updated pilot test build. See `docs/phase-5/02-version-1.9.1-refinements.md`. |
| `Phase_3_FCM_Delivery` | Android 1.9.2 + FCM worker | Secure phone registration, native push receiver, self-test button, Vault-backed sender, retry leases and per-phone outcomes. | Phone push delivery confirmed by the owner. See `docs/phase-3/05-fcm-delivery.md`. |
| `French_Account_Gmail` | Android 1.11.0 + Gmail delivery | French/English, password management, active Gmail fallback, dated flock ledger, historical production paging/server previews and protected release-signing configuration. | Latest pilot development branch. Gmail delivery confirmed in the owner's spam folder; device/business acceptance remains open. See [delivery and acceptance report](docs/delivery/phase-3-5-completion.md). |
| `Fix_Supabase_Telemetry_2026_11_04` | Cloud and Android recovery | Bounds five-minute telemetry aggregation to an indexed time window, restores PostgREST schema-cache loading, removes unused raw telemetry from Realtime, and adds Android 1.11.1 sign-in retry, REST fallback, and WebSocket watchdogs. | Current outage-recovery branch; install the named 1.11.1 APK for phone testing after checking the [incident report](docs/diagnostics/2026-11-04-supabase-recovery.md). No merge has been made. |

## Branch lineage

```text
main ─────────────── Generic browser dashboard
  └─ Dashboard_Dev  Generic development baseline (currently same revision)
       └─ Poultry_Demo
            └─ Poultry_Demo_Arduino
                 └─ Poultry_Demo_Android_Background
                      └─ Poultry_Demo_Supabase
                           └─ Supabase_MQTT_Bridge
                                └─ Android_Supabase_Cutover
                                     └─ Android_Supabase_Realtime

Android_Supabase_Realtime ── Phase_0_Baseline
                                  └─ Phase_1_Opta_Firmware
                                       └─ Phase_2_Cloud_Ingestion
                                            └─ Phase_3_Alarm_Notifications
```

The branches are intentionally separate. No Android or poultry-demo work has been merged into `main`.

## Which branch should I use?

- For a configurable generic web dashboard, use `main`.
- For the light poultry dashboard in a browser, use `Poultry_Demo`.
- For an installable phone app with local-only history, use `Poultry_Demo_Android_Background`.
- For permanent shared data across phones, use `Poultry_Demo_Supabase`.
- For the staged EMQX-to-Supabase architecture migration, use `Supabase_MQTT_Bridge`.
- For the first Android cutover test, use `Android_Supabase_Cutover`.
- For live Supabase telemetry without phone-side MQTT, use `Android_Supabase_Realtime`.
- For the current engineering implementation, use `Phase_2_Cloud_Ingestion`.
- Use `Poultry_Demo_Arduino` only when comparing with the original foreground-only prototype.

## MQTT protocol

All current dashboards use this protocol:

- Telemetry topic: `opta/outputs`
- Device-status topic: `opta/status`
- Command topic: `opta/cmd`
- Telemetry and subscriptions: QoS 0
- Commands: plain-text strings such as `D0 ON`, `LED2 OFF`, `D1 TOGGLE`, or `ALL OFF`
- Command publishing: QoS 0 with `retain: false`

The expected telemetry payload is:

```json
{
  "seq": 12,
  "up_s": 345,
  "rssi": -45,
  "outputs": {"D0":0,"D1":1,"D2":0,"D3":0},
  "leds": {"L0":1,"L1":0,"L2":0,"L3":0},
  "i1": {"volts":5.00,"temp_c":25.0,"fault":0},
  "inputs": {"I2":0,"I3":1,"I4":0,"I5":0,"I6":0,"I7":0,"I8":0}
}
```

`i1.fault` is `0` during normal operation and `1` when the analog temperature sensor reports a fault.

## Poultry input mapping

- `i1.temp_c`: poultry-house temperature
- `i1.volts`: analog sensor voltage
- `I2`, `I3`, `I4`: water cisterns 1–3
- `I5`, `I6`: alveole feed silos 1–2
- `I7`, `I8`: accepted and reserved for future equipment

## Running the web versions

Switch to `main` or `Poultry_Demo`, serve the `dist` directory with any static web server, and open it in a browser. The web application is contained in `dist/index.html`.

The browser connects using secure MQTT WebSockets (`wss://...:8084/mqtt`). Broker credentials are entered on the connection screen.

## Building the Android versions

Switch to an Android branch (`Poultry_Demo_Arduino`, `Poultry_Demo_Android_Background`, `Poultry_Demo_Supabase`, `Android_Supabase_Cutover`, or `Android_Supabase_Realtime`), then build with Android Studio using JDK 17 and Android SDK 35. From a configured command line, run:

```text
gradle --no-daemon :app:assembleDebug
```

Pushes to the Android branches run the **Build Android APK** GitHub Actions workflow. Open the successful workflow run, download the `ElMajd-Automation-debug-apk` artifact, extract it, and install `app-debug.apk` on Android 8.0 or newer.

## Supabase-only Android milestone

Version 1.7 on `Android_Supabase_Cutover` changes the phone boundary:

- the login page accepts only the Supabase email and password;
- EMQX username, password, broker URL, topics, and MQTT client ID are no longer stored on the phone;
- the foreground service reads the latest normalized device state from `device_latest` every five seconds;
- 12-hour sensor history comes from `telemetry` and production/configuration remain in their shared Supabase tables;
- commands call `send-mqtt-command` with the signed-in user's access token;
- the server validates farm membership, records the command, and publishes the plain string to EMQX with QoS 0 and retain disabled;
- the Connection tab reports Supabase session, cloud-feed freshness, Opta status, sequence, uptime, and RSSI.

This milestone deliberately keeps a foreground cloud synchronization service and the existing local temperature alert while the app is being validated. The final phase will replace polling with Supabase Realtime and replace the local alert with Firebase Cloud Messaging so alerts can arrive after Android fully stops the app.

## Supabase Realtime Android milestone

Version 1.8 on `Android_Supabase_Realtime` keeps the same authenticated cloud architecture and changes how live state reaches the phone:

- the foreground service opens an authenticated Supabase Realtime WebSocket after login;
- the channel subscribes only to `public.device_latest` rows matching the signed-in user's farm;
- telemetry changes are delivered immediately instead of waiting for a five-second polling cycle;
- a protocol heartbeat keeps the channel alive and reconnect delays increase from one to 30 seconds during an outage;
- refreshed Supabase access tokens are applied to the active channel;
- a REST read runs at startup and every five minutes to reconcile state if a Realtime event was missed;
- production, configuration, 12-hour history, and command requests continue to use authenticated HTTPS;
- the local foreground-service temperature alert remains unchanged.

Realtime improves foreground/background synchronization while Android permits the foreground service to run. It is not a replacement for server-generated push notifications: a user force-stop still prevents the app from receiving Realtime events until it is opened again.

The APK uses a repository-provided debug-only signing certificate so demo updates can be installed over earlier demo versions. This certificate must not be used for a production or Play Store release.

## Background Android behavior

On `Poultry_Demo_Android_Background`, the native Android service owns the MQTT connection instead of the WebView. It provides:

- A persistent **ElMajd monitoring is active** notification with a Stop action
- Exponential MQTT reconnection delays from 3 to 60 seconds
- A stable, phone-specific MQTT client ID
- Android Keystore encryption for saved MQTT credentials
- Optional automatic monitoring after a phone restart
- SQLite samples in five-minute buckets, retained for the most recent 12 hours
- Native alerts above 33 °C with a 30-minute repeat cooldown
- Native publishing to `opta/cmd` with QoS 0 and retain disabled
- A daily form for Stock, Sortie, and mortality, with production and production rate calculated automatically

## Daily production records on the background-only branch

Version 1.3 adds a **Production** tab to the Android app. A valid record contains:

- Production date
- Number of produced eggs
- Mortality count
- Production rate from 0 to 100 percent

The app publishes the record as JSON to `opta/production` with QoS 0 and retain disabled. The payload also contains a phone-specific `device_id` and submission timestamp. Production entries are not written to the phone's SQLite history.

Publishing to MQTT does not by itself create permanent history. Configure the EMQX rule and PostgreSQL table described in [`docs/emqx-production-storage.md`](docs/emqx-production-storage.md) before treating the confirmation in the app as a saved cloud record.

Android force-stop and the system's **Active apps → Stop** action still terminate monitoring until the app is opened again. Network outages leave gaps in local history because this version deliberately uses no external backend.

## Shared Supabase storage

`Poultry_Demo_Supabase` connects the app to the ElMajd Supabase project. The login form keeps cloud and broker authentication separate: enter the Supabase email/password plus three MQTT values—the EMQX authentication username (default `OPTAMG888`), its MQTT password, and an editable MQTT protocol client ID. A unique client ID is generated as the initial value so two phones do not disconnect one another. The broker address and topics remain predefined.

After login, Row Level Security limits access to farms assigned to that Supabase user. Version 1.5 adds transactional flock and production management. The app:

- uses a five-tab mobile layout: Overview, Status, Production, Configuration, and Connection;
- shows live temperature plus the latest production value, rate, and date on Overview;
- groups the temperature, redesigned cisterns and silos, eight available ventilator indicators, and production performance chart on Status;
- automatically scales every 12-hour sensor chart to its observed minimum and maximum;
- switches production performance between a 14-day view and an eight-week aggregated view;
- saves one telemetry snapshot per five-minute bucket in `telemetry`;
- reads the shared last 12 hours for the temperature, cistern, and silo plots;
- stores the shared actual chicken count in `flock_settings`;
- accepts daily Stock, Sortie, and mortality values instead of a manual production value;
- calculates production as `current Stock + Sortie - previous Stock`, or `0` when no earlier Stock record exists;
- deducts mortality from the flock and calculates production percentage automatically when a daily record is saved;
- deletes production records through a protected database function and restores their deducted mortality;
- charts production percentage and mortality for the latest seven days;
- loads the latest shared production records on every authorized phone;
- keeps MQTT command publishing at QoS 0 with retain disabled.

The database schema and security policies are versioned in [`supabase/migrations/20261024000000_elmajd_shared_storage.sql`](supabase/migrations/20261024000000_elmajd_shared_storage.sql) and [`supabase/migrations/20261024010000_flock_production_dashboard.sql`](supabase/migrations/20261024010000_flock_production_dashboard.sql). Apply both migrations in order to a new Supabase project before changing the app's project URL or publishable key.

Unlike the preceding background branch, a successful production submission in this branch means Supabase committed the record. MQTT remains responsible for live device data and control, while Supabase provides durable cross-phone history. If the phone is offline, live MQTT and cloud uploads resume only after connectivity returns; this version does not yet queue missed Supabase writes for later replay.

## Supabase–EMQX bridge development

`Supabase_MQTT_Bridge` adds the server-side foundation for removing the direct
MQTT connection from Android. EMQX sends telemetry and device status to a
protected Supabase Edge Function; authenticated Android users will read the
result through Supabase. Commands pass through another Edge Function, which
publishes the validated plain string through the EMQX API with QoS 0 and retain
disabled.

The initial branch commit does not cut the Android app over yet. Deployment
requires an EMQX API application and a webhook secret, so direct MQTT remains
active until the bridge passes a live end-to-end test. Setup and rollout are
documented in [`docs/supabase-mqtt-bridge.md`](docs/supabase-mqtt-bridge.md).

## Security

Do not commit Wi-Fi passwords, MQTT passwords, private certificates, or production signing keys. Give every Opta, browser, and phone a unique MQTT client ID so one connection does not disconnect another.
