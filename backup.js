"use strict";
function bindBackupControls(setStatus, onImported, confirmImport = () => true) {
  function exportBackup() {
    chrome.storage.local.get(null, (storage) => {
      if (chrome.runtime.lastError)
        return setStatus(chrome.runtime.lastError.message, true);
      const backup = {
        format: "danmed-settings-backup",
        version: 1,
        exportedAt: new Date().toISOString(),
        data: storage,
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `danmed-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setStatus("Backup exported.");
    });
  }

  function importBackup(file) {
    const reader = new FileReader();
    reader.onerror = () => setStatus("Could not read the backup file.", true);
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const data =
          parsed.data && typeof parsed.data === "object" ? parsed.data : parsed;
        const imported = {};
        if (
          data.extensionSettings &&
          typeof data.extensionSettings === "object"
        ) {
          imported.extensionSettings = {
            ...DEFAULT_SETTINGS,
            ...data.extensionSettings,
          };
        }
        ["snoozedTasks", "customPaletteColors"].forEach((key) => {
          if (data[key] && typeof data[key] === "object")
            imported[key] = data[key];
        });
        if (imported.customPaletteColors) {
          const colors = imported.customPaletteColors;
          if (
            !Array.isArray(colors) ||
            !colors.every(
              (hex) => typeof hex === "string" && /^#[0-9a-f]{6}$/i.test(hex),
            )
          )
            throw new Error("Invalid palette colors in backup.");
          imported.paletteLabels = {};
          for (const value of colors) {
            const hex = value.toLowerCase();
            const name = data.paletteLabels?.[hex];
            if (typeof name === "string" && name.trim())
              imported.paletteLabels[hex] = name.trim().slice(0, 36);
          }
        }
        if (data.shortcutLists && typeof data.shortcutLists === "object")
          imported.shortcutLists = data.shortcutLists;
        if (!Object.keys(imported).length)
          throw new Error("No DanMed settings were found in that file.");
        if (!confirmImport()) return;
        chrome.storage.local.set(imported, () => {
          if (chrome.runtime.lastError)
            return setStatus(chrome.runtime.lastError.message, true);
          setStatus("Backup imported successfully.");
          onImported();
        });
      } catch (error) {
        setStatus(
          error instanceof SyntaxError
            ? "Choose a valid DanMed JSON backup."
            : error.message,
          true,
        );
      }
    };
    reader.readAsText(file);
  }

  document
    .getElementById("exportSettings")
    .addEventListener("click", exportBackup);
  document
    .getElementById("importSettings")
    .addEventListener("click", () =>
      document.getElementById("importFile").click(),
    );
  document.getElementById("importFile").addEventListener("change", (event) => {
    if (event.target.files[0]) importBackup(event.target.files[0]);
    event.target.value = "";
  });
}
