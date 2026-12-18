"use strict";
const SHORTCUT_EDITORS = [
  [
    "locationShortcuts",
    "Location shortcuts",
    "Quick location choices used in supported ModMed forms.",
    false,
  ],
  [
    "staffShortcuts",
    "Staff shortcuts",
    "Shared quick staff choices used in task assignment and supported staff selectors.",
    false,
  ],
  [
    "providerShortcuts",
    "Provider shortcuts",
    "Quick provider choices used in supported provider selectors.",
    false,
  ],
  [
    "attachmentDocumentShortcuts",
    "Attachment document shortcuts",
    "Buttons that fill attachment titles and categories. These shortcuts can be edited or added, but not reordered or pinned.",
    false,
    "attachment",
  ],
  [
    "faxLabels",
    "Fax labels",
    "These labels replace the suggestions in fax task details. Drag to reorder, or remove all to use ModMed suggestions.",
    false,
    "fax",
  ],
];
let settings = { ...DEFAULT_SETTINGS };
let storageSnapshot = {};
let shortcutLists = window.DanMedCleanShortcutLists(
  structuredClone(window.DANMED_DEFAULT_SHORTCUT_LISTS),
);


function setStatus(message, isError = false) {
  const status = document.getElementById("saveStatus");
  clearTimeout(setStatus.timer);
  if (!isError)
    setStatus.timer = setTimeout(
      () => (status.textContent = "Saved locally"),
      3500,
    );
  status.textContent = message;
  status.style.color = isError ? "#b91c1c" : "";
}

function renderSettings() {
  const container = document.getElementById("settingsContainer");
  container.replaceChildren();

  SETTING_GROUPS.forEach((group, index) => {
    const section = document.createElement("section");
    section.className = "settings-section";
    section.dataset.index = index;

    group.settings.forEach(([id, label, description]) => {
      const row = document.createElement("label");
      row.className = "setting-row";
      row.innerHTML = `<span class="avatar" aria-hidden="true" data-tone="${["5", "0", "1"][index]}"><i data-icon="${featureIcons[id]}"></i></span><div><div class="setting-label">${label}</div><div class="setting-description">${description}</div></div>`;
      const switchLabel = document.createElement("span");
      switchLabel.className = "switch";
      switchLabel.innerHTML = `<input type="checkbox" role="switch" data-setting="${id}" aria-label="${label}"><span class="slider"></span>`;
      switchLabel.querySelector("input").checked = settings[id] !== false;
      switchLabel
        .querySelector("input")
        .addEventListener("change", (event) =>
          updateSetting(id, event.target.checked),
        );
      row.appendChild(switchLabel);
      section.appendChild(row);
    });
    container.appendChild(section);
  });

  document.getElementById("masterEnable").checked =
    settings.masterEnable !== false;
  updateSummary();
}

function saveShortcutLists(message = "Shortcut lists saved.") {
  chrome.storage.local.set({ shortcutLists }, () => {
    if (chrome.runtime.lastError)
      setStatus(
        `Could not save shortcuts: ${chrome.runtime.lastError.message}`,
        true,
      );
    else setStatus(message);
  });
}

function updateSummary(storage = storageSnapshot) {
  const enabled = allFeatureIds.filter((id) => settings[id] !== false).length;
  const active = settings.masterEnable !== false;
  document.getElementById("enabledCount").innerHTML =
    `${active ? enabled : 0}<small> / ${allFeatureIds.length}</small>`;
  document.getElementById("state").textContent = active ? "Active" : "Paused";
  filterRows();
  const snoozed =
    storage.snoozedTasks && typeof storage.snoozedTasks === "object"
      ? Object.keys(storage.snoozedTasks).length
      : 0;
  const colors =
    storage.customPaletteColors &&
    typeof storage.customPaletteColors === "object"
      ? Object.keys(storage.customPaletteColors).length
      : 0;
  document.getElementById("snoozeCount").textContent = snoozed;
  document.getElementById("colorCount").textContent = colors;
}

function updateSetting(id, value) {
  settings[id] = value;
  chrome.storage.local.set({ extensionSettings: settings }, () => {
    if (chrome.runtime.lastError) {
      setStatus(
        `Could not save settings: ${chrome.runtime.lastError.message}`,
        true,
      );
      return;
    }
    setStatus(
      `${settingLabels[id] || "Setting"} ${value ? "enabled" : "disabled"}.`,
    );
    updateSummary();
  });
}

function loadStorage(initialVisit = false) {
  chrome.storage.local.get(
    [
      "extensionSettings",
      "snoozedTasks",
      "customPaletteColors",
      "shortcutLists",
    ],
    (storage) => {
      storageSnapshot = storage;
      settings = { ...DEFAULT_SETTINGS, ...(storage.extensionSettings || {}) };
      shortcutLists = window.DanMedCleanShortcutLists(
        structuredClone(window.DANMED_DEFAULT_SHORTCUT_LISTS),
      );
      Object.keys(shortcutLists).forEach((key) => {
        if (storage.shortcutLists?.[key])
          shortcutLists[key] = storage.shortcutLists[key];
      });
      if (
        !storage.shortcutLists?.staffShortcuts &&
        storage.shortcutLists?.taskStaffShortcuts
      ) {
        shortcutLists.staffShortcuts = storage.shortcutLists.taskStaffShortcuts;
      }
      window.DanMedCleanShortcutLists(shortcutLists);
      renderSettings();
      renderShortcutEditors();
      updateSummary(storage);
      if (initialVisit === true) revealDestination();
    },
  );
}

function resetSettings() {
  if (
    !window.confirm(
      "Reset all DanMed feature switches to their defaults? Saved snoozed tasks and colors will not be deleted.",
    )
  )
    return;
  settings = { ...DEFAULT_SETTINGS };
  chrome.storage.local.set({ extensionSettings: settings }, () => {
    if (chrome.runtime.lastError)
      return setStatus(chrome.runtime.lastError.message, true);
    setStatus("Settings reset to defaults.");
    renderSettings();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("version").textContent =
    `Version ${chrome.runtime.getManifest().version}`;
  document
    .getElementById("masterEnable")
    .addEventListener("change", (event) =>
      updateSetting("masterEnable", event.target.checked),
    );
  document
    .getElementById("resetSettings")
    .addEventListener("click", resetSettings);
  bindBackupControls(setStatus, loadStorage);
  loadStorage(true);
});
const featureIcons = Object.fromEntries(
  allFeatureIds.map((id, i) => [
    id,
    [
      "list-checks",
      "notebook-text",
      "package",
      "clipboard-check",
      "shield-check",
      "map-pin",
      "users",
      "stethoscope",
      "printer",
      "calendar-days",
      "receipt-text",
      "paperclip",
    ][i],
  ]),
);
const filters = [...document.querySelectorAll(".filters button")];
const search = document.getElementById("search");
function filterRows() {
  const index = filters.findIndex((button) => button.ariaPressed === "true");
  let count = 0;
  document.querySelectorAll(".setting-row").forEach((row) => {
    row.hidden =
      (!!index && +row.parentElement.dataset.index !== index - 1) ||
      !row.textContent
        .toLowerCase()
        .includes(search.value.trim().toLowerCase());
    if (!row.hidden) count++;
  });
  document.getElementById("empty").hidden = count > 0;
}
filters.forEach(
  (button) =>
    (button.onclick = () => {
      filters.forEach(
        (other) => (other.ariaPressed = String(other === button)),
      );
      filterRows();
    }),
);
search.oninput = filterRows;
function revealDestination() {
  const [section, key] = location.hash.split("/");
  document
    .querySelectorAll(".dm-destination")
    .forEach((el) => el.classList.remove("dm-destination"));
  if (!key) return;
  const editor = section === "#shortcuts";
  const target = editor
    ? [...document.querySelectorAll("[data-editor]")].find(
        (card) => card.dataset.editor === key,
      )
    : [...document.querySelectorAll("[data-setting]")]
        .find((input) => input.dataset.setting === key)
        ?.closest(".setting-row");
  if (!target) return;
  if (!editor && target.hidden) {
    search.value = "";
    filters[0].click();
  }
  target.classList.add("dm-destination");
  const focus = editor
    ? target.querySelector("h3")
    : target.querySelector("input");
  if (editor) focus.tabIndex = -1;
  focus.focus({ preventScroll: true });
  target.scrollIntoView({ block: editor ? "start" : "center" });
}
function navigate() {
  const links = [...document.querySelectorAll("nav a")];
  const current =
    links.find((link) => link.hash === location.hash.split("/")[0]) || links[0];
  for (const link of links) {
    document.querySelector(link.hash).hidden = link !== current;
    if (link === current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  document.querySelector("h1").textContent = current.textContent;
  document.getElementById("resetSettings").hidden = current !== links[0];
  window.scrollTo(0, 0);
  revealDestination();
}
window.onhashchange = navigate;
navigate();
document.getElementById("help").onclick = () =>
  document.querySelector("dialog").showModal();
// Chrome can return object keys in a different order. Only array order matters here.
function shortcutSnapshot(lists) {
  return JSON.stringify(lists, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value
  );
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  for (const key of ["snoozedTasks", "customPaletteColors"])
    if (changes[key]) storageSnapshot[key] = changes[key].newValue;
  if (
    changes.shortcutLists &&
    shortcutSnapshot(changes.shortcutLists.newValue) !==
      shortcutSnapshot(shortcutLists)
  )
    loadStorage();
  if (changes.extensionSettings) {
    settings = { ...DEFAULT_SETTINGS, ...changes.extensionSettings.newValue };
    document
      .querySelectorAll("[data-setting]")
      .forEach((el) => (el.checked = settings[el.dataset.setting] !== false));
    document.getElementById("masterEnable").checked =
      settings.masterEnable !== false;
  }
  updateSummary();
});
