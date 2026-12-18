"use strict";

const DEFAULT_SETTINGS = {
  masterEnable: true,
  featureTaskTools: true,
  featureHover: true,
  appointmentHighlighting: true,
  locationShortcuts: true,
  taskStaffShortcuts: true,
  staffShortcuts: true,
  providerShortcuts: true,
  payerShortcuts: true,
  faxOptionRenaming: true,
  otcChargeShortcuts: true,
  eligibilityHelper: true,
  selfPayOverrides: true,
  attachmentDocumentShortcuts: true,
};

const SETTING_GROUPS = [
  {
    title: "Task management",
    description: "Organize tasks and preview notes without leaving ModMed.",
    settings: [
      [
        "featureTaskTools",
        "Task snoozing, labels & colors",
        "Filter received and snoozed tasks by color, label, or snooze date.",
      ],
      [
        "featureHover",
        "Note hover previews",
        "Shows note content when you hover over task rows.",
      ],
    ],
  },
  {
    title: "ModMed shortcuts",
    description: "Speed up common selections in supported forms.",
    settings: [
      [
        "otcChargeShortcuts",
        "OTC charge shortcuts",
        "Adds configured products and charges to the selector.",
      ],
      [
        "eligibilityHelper",
        "Eligibility report helper",
        "Sets the USFAS eligibility report to show 100 records.",
      ],
      [
        "payerShortcuts",
        "Insurance payer shortcuts",
        "Groups common commercial, military, Medicaid, Medicare, and supplemental payers.",
      ],
      [
        "locationShortcuts",
        "Location shortcuts",
        "Adds quick location choices, including Raleigh.",
      ],
      [
        "staffShortcuts",
        "Staff and task staff shortcuts",
        "Controls both task assignment and supported staff selectors.",
      ],
      [
        "providerShortcuts",
        "Provider shortcuts",
        "Adds provider selection shortcuts.",
      ],
      [
        "faxOptionRenaming",
        "Fax option renaming",
        "Replaces fax task suggestions with your labels from Edit shortcuts.",
      ],
    ],
  },
  {
    title: "Billing & display automation",
    description: "Apply visual helpers and guarded billing automations.",
    settings: [
      [
        "appointmentHighlighting",
        "Appointment highlighting",
        "Highlights New Patient, Salon, and Laser appointments.",
      ],
      [
        "selfPayOverrides",
        "Self-pay charge overrides",
        "Applies configured self-pay fee schedule overrides with safety checks.",
      ],
      [
        "attachmentDocumentShortcuts",
        "Attachment document shortcuts",
        "Adds L3000 and Vascular document shortcuts.",
      ],
    ],
  },
];

const allFeatureIds = SETTING_GROUPS.flatMap((group) =>
  group.settings.map(([id]) => id),
);
const settingLabels = Object.fromEntries(
  SETTING_GROUPS.flatMap((group) =>
    group.settings.map(([id, label]) => [id, label]),
  ),
);
