# Android Noir & Orange

Branch `Android_Noir_Orange`, based on `Opta_Fan_Mapping_V2_V5`. Android **1.26.0 (46)**. No merge. This applies the approved Noir & Orange mock-up with the owner's correction: Accueil retains **Effectif, Œufs, Ponte and Aliment** in its existing two-by-two grid below the building model.

## Presentation

Charcoal headers and selected navigation items contrast with white cards and orange primary actions. The existing logo has a white-letter variant for the dark header. The same building, four cisterns, two silos, fans, cooling pads and feeding-chain visualizations remain interactive. Source and connection indicators still open Communication. Temperature stays an explicitly labelled estimate. Daily/weekly laying and mortality charts, age weeks, carton stock and detailed analysis remain available.

The five navigation destinations remain Accueil, État, 3D, Saisie and Historique. Header labels and the category menu support French and English. Account labels are derived from the signed-in client state, rather than sample identities.

## Settings categories

The gear opens Élevage and Application groups. Categories show the existing controls on focused pages:

- Effectif et âge: the original dated flock adjustments, reason/category validation, movement history and age reference.
- Ventilation: the existing saved first-stage threshold and monitoring controls.
- Aliment et livraisons: the existing two 15-tonne inventories, combined S1-first delivery, audited actions and receipts.
- Alvéoles: receipts, authorized edits/deletions, stock reference and consumption.
- Langue: the existing language selector.
- Mot de passe: the existing current/new/confirmation form and authenticated account operation.
- Communication: the existing live diagnostics, notification registration and pilot command controls.

No duplicate cloud forms or business write handlers were introduced. Overview shortcuts route to their relevant category. Feed opened from Accueil returns there; feed opened from Settings returns to the menu. Sign-out forwards to the existing logout handler, including clearing saved form secrets. Existing role and offline restrictions remain authoritative.

## Production

The original Stock, Sortie and mortality inputs become compact icon cards. The dark calculation panel still uses the authenticated server preview, including the initial-stock rule, validity checks, remaining flock and packaging use. Formula details are collapsed but remain accessible. Date selection, checked-result messages, saving, corrections, deletion permissions, pagination, date filters, CSV export and the production ledger keep their existing handlers. Draft values are preserved across category and language changes.

## Native system bars

The native safe-area helper continues consuming the maximum system-bar, cutout and keyboard insets. Its measured top inset is painted charcoal, with light status icons. Navigation/keyboard margins keep the light background and dark navigation icons. No fixed status-bar height or second CSS inset was added. A native graphics test checks top/bottom colors together with the safe content bounds; the earlier portrait, rotation, keyboard and Android-version tests remain.

## Validation and deployment

Browser UI tests exercise the original workflows using a mocked native bridge. The new Noir test checks the four KPI order, dark header, seven settings categories, shortcuts/back paths, real password form, French/English, retained drafts, viewer/offline controls, logout clearing and 320/390/768-pixel layouts. These fixtures do not contact the farm. Existing reads and phone registration are distinguished from business writes.

GitHub Actions builds the signed pilot APK, compiles release mode, verifies the certificate, runs the full UI suite and native layout tests, and compiles the unchanged Opta firmware. No Supabase migration, sensor retention change, broker configuration or firmware flash is needed for this design update. Firmware **4.6.0-fan-remap** and its V2/V5 shared I7 assignment remain the current baseline.

Phone acceptance: install 1.26.0 over the current pilot version, verify header/status-bar spacing and fresh data, check the four home metrics against saved records, browse each settings category, and confirm the real production preview before recording a genuine production day. The prototype's example values are not application defaults.
