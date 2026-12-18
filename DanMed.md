# DanMed

DanMed is a Manifest V3 browser extension that adds workflow shortcuts, task-management tools, billing helpers, attachment shortcuts, and display improvements to the ModMed EMA staff application.

The extension is intended for the ModMed staff application at `https://*.modmedapp.com/ema/web/practice/staff/*`.

> **Important:** DanMed changes the ModMed page interface and automates selections based on the current ModMed DOM. ModMed updates can change selectors or page behavior and may require corresponding updates to the extension. Review automated billing and insurance behavior before relying on it in a production workflow.

## Features

### Task management

- Snooze tasks and persist snooze metadata.
- Add task labels and row colors.
- Display a dedicated label column in the task list.
- Add a Snoozed task tab.
- Show note previews when hovering over task rows.
- Automatically set **View Records By** to **100** on task-management pages.

### ModMed shortcuts

- **OTC Charge Shortcuts** — quick selection of configured OTC products and charges.
- **Insurance Payer Shortcuts** — grouped payer shortcuts for common commercial, military, Medicaid, Medicare, and supplemental payers.
- **Location Shortcuts** — quick location selection, including Raleigh.
- **Task Staff Shortcuts** — quick staff assignment options in task workflows.
- **Staff Shortcuts** — staff selection shortcuts in supported ModMed forms.
- **Provider Shortcuts** — provider selection shortcuts.
- **Fax Option Renaming** — clearer labels for supported fax options.

### Appointment and billing helpers

- Highlight New Patient, Salon, and Laser appointments.
- Apply self-pay billing overrides when the configured self-pay fee schedule is detected.
- Detect unprocessed CPT codes before applying self-pay overrides.
- Preserve existing safety checks so an already-overridden bill is not repeatedly overridden unless new CPT codes are present.

### Attachment document shortcuts

When the attachment title field is available, DanMed adds two buttons:

- **L3000** — sets the title to `L3000 Proof of Delivery` and selects the `DME` category.
- **Vascular** — sets the title to `Vascular Referral` and selects the `Clinical Document` category.

The shortcuts dispatch input/change events, select the filtered Angular dropdown option, and blur the field to commit the selection.

### Page titles

DanMed updates the browser tab title as ModMed navigates between routes:

| ModMed route | Tab title |
|---|---|
| Master Check-In home | `Appt Flow` |
| Check In for a patient | `Check In: [Patient Name]` |
| Check Out for a patient | `Check Out: [Patient Name]` |
| Patient chart overview | `[Patient Name]` |
| Patient Financials | `[Patient Name]: Financials` |
| Patient Contact Info | `[Patient Name]: Contact Info` |
| Patient chart Tasks | `[Patient Name]: Tasks` |
| Patient Insurance | `[Patient Name]: Insurance` |
| Task list | `Tasks` |
| Task details | `Task Details: [Patient Name]` |
| Scheduler | `Schedule` |

Patient names are read from the visible ModMed patient header and are reapplied after delayed Angular rendering and single-page-app navigation.

### Records-per-page automation

DanMed automatically selects **100** for **View Records By** on:

- Task-management pages, which normally default to 10.
- Received faxes, which normally default to 25.

The setting is reapplied after ModMed rerenders the page or changes routes.

### Insurance Eligibility Report helper

On the USFAS ModMed staff site, DanMed sets the Insurance Eligibility Report to show 100 records. The **Eligibility Report Helper** switch on the dashboard controls this feature and respects the master **Extension Enabled** switch.

## Popup controls

Open **Dashboard** to manage feature switches or **Edit shortcuts** to go directly to the editor. Both links open in a new tab. **Export backup** downloads a JSON file. **Import backup** restores the matching categories after confirmation. Only import trusted backups and protect files containing task data.

All feature switches are enabled by default. Turning off the master switch disables all feature-gated behavior without deleting saved settings.

## Dashboard

DanMed includes a full-page dashboard registered as the extension's Options page. Open it from the **Dashboard** link in the popup or from the browser's extension details page. The dashboard provides grouped feature controls, active-feature and stored-data summaries, reset-to-default behavior, and JSON export/import for local settings backups.

Users can edit the Location, shared Staff, Provider, and Attachment Document shortcut lists. Insurance Payer shortcuts remain available in ModMed using their built-in defaults, but are not configurable in the dashboard. The shared Staff list is used by both task assignment and staff selectors, and both are controlled by one toggle. Native search fields now filter matching Location, Staff, Task Staff, Provider, OTC, Payer, and Attachment shortcuts alongside the native dropdown or form options. Staff and provider labels are normalized without the former person emoji prefix. Location, Staff, and Provider entries support editing, adding, removing, reordering, and pinning. Attachment shortcuts support editing, adding, and removing; they cannot be reordered or pinned. Their category field provides a filtered autocomplete from the supported ModMed category list and only accepts a listed category. Pinned entries appear first in the supported ModMed shortcut lists. Each injected shortcut includes a star control that pins or unpins it without selecting the shortcut. OTC charge shortcuts remain fixed and are intentionally not exposed in the editor.

In Shortcut editor, groups expand to show all cards. Reordering keeps your page position. Drag a card by its body within its list. The blue line shows the drop position. Pinned cards stay above other shortcuts and move within their own group. Open the three-dot menu on a card to edit, remove, pin or move it as supported. The list menu restores defaults. Use the plus button to add a card. Search matches labels, search values, document titles and categories. Clear search to reorder. Attachments stay in fixed order. Dashboard changes are saved through `chrome.storage.local` and are applied to open ModMed tabs through the content script's storage-change listener. The dashboard does not require tab access or additional host permissions.

## Installation in Chrome or Edge

1. Download or clone this repository.
2. Open the browser extensions page:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose the repository's `DanMed` directory—the directory containing `manifest.json`.
6. Open or refresh a ModMed staff page.
7. Click the DanMed icon and configure the feature switches.

After pulling new changes, return to the extensions page and click **Reload** for DanMed. Refresh any open ModMed tabs afterward.

## Repository layout

```text
DanMed/
├── manifest.json   # Manifest V3 metadata, permissions, and content-script registration
├── content.js      # Shared settings, route titles, task tools, and page automation
├── eligibility-helper.js # Insurance Eligibility Report workflow
├── page-context.js # Angular page-context bridge for the eligibility helper
├── features.js     # Integrated shortcut, appointment, billing, and attachment features
├── popup.html      # Navigation and backup actions
├── popup.js        # Popup backup controls
├── dashboard.html  # Full-page Options dashboard
├── dashboard.js    # Dashboard settings, summaries, and backup actions
├── dashboard.css   # Dashboard layout and styling
├── shortcut-data.js # Shared default editable shortcut lists
├── styles.css      # Injected ModMed page styles
└── icon.png        # Extension icon
```

## Development

The extension is plain JavaScript and does not require a build step or package manager.

Useful checks:

```bash
node --check DanMed/content.js
node --check DanMed/eligibility-helper.js
node --check DanMed/page-context.js
node --check DanMed/features.js
node --check DanMed/popup.js
node --check DanMed/dashboard.js
```

When adding a feature:

1. Add a default setting to both `DanMed/content.js` and `DanMed/settings.js`.
2. Add a matching entry to SETTING_GROUPS in `DanMed/settings.js`.
3. Guard the feature with `window.DanMedFeatureEnabled('settingName')`.
4. Add cleanup behavior when the feature is disabled.
5. Test the feature after a full page load and after in-app ModMed navigation.
6. Reload the unpacked extension and refresh the ModMed tab.

## Permissions and scope

DanMed requests only the `storage` permission. Its content scripts are limited by the manifest to ModMed EMA staff routes matching:

```text
https://*.modmedapp.com/ema/web/practice/staff/*
```

The extension does not require TamperMonkey or ViolentMonkey. Integrated scripts run as part of DanMed's content-script and feature-module load order.
The eligibility helper is additionally limited to `https://usfas.modmedapp.com/ema/web/practice/staff/*`; its page-context bridge is exposed only on that host.

## Source history

The current implementation was based on the DanMed baseline at commit `8c3c366` and incorporates functionality adapted from the related TamperMonkey and ViolentMonkey repositories. The current GitHub `main` branch contains the integrated extension implementation.

## Interface redesign

The dashboard and popup use shared settings.js definitions. Navigate to Shortcut editor to edit lists or Backup & restore to transfer data. Export a backup before replacing an existing installation. Keep backups private.

The interface uses original styling informed by Nordhealth's public design guidance. No proprietary Nordhealth packages are included. Inter and Lucide licenses are included in assets. The logo was redrawn from the supplied reference. No build, remote font server or external scripts are required.

## 4.9.5 · In-page controls

Task actions, note previews, color selection, appointment markers, shortcut menus, payer groups and document shortcuts use the dashboard palette. Tab through the snooze or color controls and press Escape to dismiss. Select No color to remove a row color. Existing feature settings, shortcut data and backup format are unchanged.

To update an unpacked installation, export a backup first. Replace the files inside the existing extension directory, reload DanMed at chrome://extensions and refresh ModMed after saving any work.

## 4.9.6 · Named color palettes

In the task grid, select Color or the current color name. Choose a tile to highlight the row or No color to clear it. Edit palette changes shades and optional names. Add color suggests a new shade. Click its swatch to customize it, enter a name and select Save palette. Select the new tile to apply it.

Each shade has one optional name shared across tasks. Renaming it updates its button text. Task labels and snooze dates are separate. Changing a shade or deleting it from the palette leaves the original highlight on existing tasks until you change or clear it. Colors and names are stored locally and included in JSON backups. Older palettes retain their original colors.

The Task tools column after Priority contains Snooze, task labels and Color for both associated and unassociated tasks. When a Task ID header is present, DanMed looks there before other cells. Existing records are retained under their original keys. If an older version used a patient number as a task identifier, check those snoozes manually after updating.

## 4.9.7 · Remove task labels

Click × on the task label in Task tools to clear it without changing the snooze date, row color or saved notes. This also works after a snooze expires. In Edit snooze, clear the label before choosing Unsnooze to remove both at once. Leaving the field unchanged retains the label.

## 4.9.8 · Shortcut search

Use the usual ModMed search box. DanMed matches shortcut labels and saved search values as you type, including words entered out of order. The extension follows the open dropdown when its input, list or results panel is replaced. OTC search includes product codes and descriptions. Native search results remain available. Reload DanMed and refresh existing ModMed tabs after updating.

## 4.9.9 · Fax labels and snooze fields

When Fax option renaming is on, DanMed shows its own list in the fax task details field. The ten original custom names are the defaults. Use Edit shortcuts → Fax labels to add, edit, remove, or reorder them. Type to filter, click a label or use the arrow keys and Enter. Free text is still supported. Disable Fax option renaming to use native suggestions. Labels are saved with the other shortcut lists and included in backups.

The optional snooze label field is blank for unlabeled tasks. Saved task labels still appear for editing.

## 4.10.0 · Task filters

Use the bar above the task grid to combine a row color and a task label. Choose Has color, No color, Has label or No label to check for missing or assigned values. Snoozed also offers the return dates in the loaded list. Filters apply together to tasks on the current ModMed page. Clear filters resets only the current view. Received and Snoozed remember separate choices until the task management page closes or reloads. Changing filters leaves task settings intact.

## 4.10.1 · Shortcut headings

Select Edit next to a shortcut heading to open its highlighted editor in a new dashboard tab. Both staff dropdowns use the same editor. The heading count tracks matching results. Insurance payers and OTC charges use fixed lists, so Settings opens the corresponding feature switch. The navigation service worker opens only predefined DanMed dashboard sections. No new permissions are required.
