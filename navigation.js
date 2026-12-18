// Only open DanMed destinations known to this extension.
const destinations = new Map([
  ["locationShortcuts", "shortcuts"],
  ["staffShortcuts", "shortcuts"],
  ["providerShortcuts", "shortcuts"],
  ["attachmentDocumentShortcuts", "shortcuts"],
  ["faxLabels", "shortcuts"],
  ["otcChargeShortcuts", "dashboard"],
  ["payerShortcuts", "dashboard"],
]);

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (
    sender.id !== chrome.runtime.id ||
    message?.type !== "DANMED_OPEN_SECTION"
  )
    return;
  const section = destinations.get(message.key);
  if (!section) return;
  const url = chrome.runtime.getURL(
    "dashboard.html#" + section + "/" + message.key,
  );
  chrome.tabs.create({ url, active: true }, () =>
    respond({ opened: !chrome.runtime.lastError }),
  );
  return true;
});
