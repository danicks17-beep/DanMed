"use strict";
document.getElementById("version").textContent =
  "v" + chrome.runtime.getManifest().version;
bindBackupControls(
  (message, isError = false) => {
    const status = document.getElementById("saveStatus");
    status.textContent = message;
    status.classList.toggle("error", isError);
  },
  () => {},
  () =>
    window.confirm(
      "Replace the matching settings, shortcuts or task data in this browser with the selected backup?",
    ),
);
