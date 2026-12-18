"use strict";

// Keep colors as hex strings for compatibility with DanMed task records and backups.
const danMedSwatches = {
  "#fef08a": "Lemon",
  "#bbf7d0": "Mint",
  "#bae6fd": "Sky",
  "#fbcfe8": "Rose",
  "#fed7aa": "Peach",
  "#ddd6fe": "Lavender",
  "#99f6e4": "Aqua",
  "#fecaca": "Coral",
  "#e2e8f0": "Slate",
  "#d9f99d": "Lime",
  "#c7d2fe": "Periwinkle",
};
function danMedColorName(hex, labels) {
  const name = labels?.[String(hex).toLowerCase()];
  return typeof name === "string" ? name.trim().slice(0, 36) : "";
}
function showColorPalettePopup(trigger, row, taskId) {
  document
    .querySelectorAll(".modmed-color-palette-popup, .snooze-picker-popover")
    .forEach((el) => el.remove());
  chrome.storage.local.get(
    ["customPaletteColors", "paletteLabels"],
    (storage) => {
      if (!trigger.isConnected) return;
      const presets = Object.keys(danMedSwatches);
      const saved = Array.isArray(storage.customPaletteColors)
        ? storage.customPaletteColors
            .filter((h) => /^#[0-9a-f]{6}$/i.test(h))
            .map((h) => h.toLowerCase())
        : [];
      let colors = saved.length ? saved : presets.slice(0, 7);
      let labels = storage.paletteLabels || {};
      const active = trigger.dataset.color.toLowerCase();
      function node(tag, cls, text) {
        const el = document.createElement(tag);
        el.className = cls;
        if (text) el.textContent = text;
        return el;
      }
      function action(cls, text, fn) {
        const b = node("button", cls, text);
        b.type = "button";
        b.onclick = fn;
        return b;
      }
      const panel = node("div", "modmed-color-palette-popup");
      const body = node("div", "dm-palette-body");
      panel.append(body);
      function title(value) {
        panel.querySelector(".danmed-panel-title").firstChild.textContent =
          value;
        panel.setAttribute("aria-label", value);
        placeDanMedPanel(panel, trigger);
      }
      function select(hex) {
        applyRowColor(row, hex);
        updateTaskColor(taskId, hex);
        panel.remove();
        setTimeout(injectTaskCustomColumns, 50);
      }
      function picker() {
        const list = node("div", "dm-color-grid");
        const options = ["", ...colors];
        if (active && !options.includes(active)) options.push(active);
        for (const hex of options) {
          const name = hex
            ? danMedColorName(hex, labels) ||
              danMedSwatches[hex] ||
              hex.toUpperCase()
            : "No color";
          const b = action("modmed-palette-swatch", "", () => select(hex));
          b.setAttribute("aria-pressed", String(hex === active));
          const dot = node(
            "span",
            hex ? "dm-color-chip" : "dm-color-chip dm-blank",
          );
          if (hex) dot.style.backgroundColor = hex;
          b.title = hex ? name + " · " + hex : name;
          b.append(dot, node("span", "dm-color-name", name));
          list.append(b);
        }
        const footer = node("div", "dm-color-actions");
        footer.append(
          action("modmed-settings-toggle", "Edit palette", () => editor(false)),
          action("dm-color-add", "Add color", () => editor(true)),
        );
        body.replaceChildren(list, footer);
        if (panel.isConnected) {
          title("Row color");
          list.querySelector("[aria-pressed=true]")?.focus();
        }
      }
      function editor(addNew) {
        const help = node(
          "div",
          "dm-palette-help",
          "Choose a swatch to change its shade. Labels are optional.",
        );
        const list = node("div", "dm-color-list");
        const message = node("div", "dm-color-error");
        message.setAttribute("role", "alert");
        function add(hex, name) {
          const item = node("div", "dm-color-entry");
          const color = node("input", "dm-color-input");
          color.type = "color";
          color.value = hex;
          const label = node("input", "dm-color-label");
          label.type = "text";
          label.maxLength = 36;
          label.autocomplete = "off";
          label.value = name;
          function describe() {
            label.placeholder =
              danMedSwatches[color.value] || color.value.toUpperCase();
            color.title = color.value.toUpperCase();
            color.setAttribute(
              "aria-label",
              "Change shade for " + (label.value || label.placeholder),
            );
            label.setAttribute("aria-label", "Label for " + color.value);
            remove.setAttribute(
              "aria-label",
              "Remove " + (label.value || label.placeholder),
            );
          }
          const remove = action("dm-color-remove", "", () => {
            item.remove();
            message.textContent = "";
            list.querySelector("input[type=text]")?.focus();
            placeDanMedPanel(panel, trigger);
          });
          remove.title = "Remove from palette";
          color.oninput = label.oninput = describe;
          describe();
          item.append(color, label, remove);
          list.append(item);
          return label;
        }
        function append() {
          const used = new Set(
            [...list.querySelectorAll("input[type=color]")].map(
              (el) => el.value,
            ),
          );
          let next = presets.find((hex) => !used.has(hex));
          while (!next || used.has(next))
            next =
              "#" +
              Array.from({ length: 3 }, () =>
                Math.floor(184 + Math.random() * 71).toString(16),
              ).join("");
          const field = add(next, "");
          message.textContent = "";
          placeDanMedPanel(panel, trigger);
          field.focus({ preventScroll: true });
          list.scrollTop = list.scrollHeight;
        }
        for (const hex of colors) add(hex, danMedColorName(hex, labels));
        const footer = node("div", "dm-color-actions");
        const save = action("modmed-save-colors-btn", "Save palette", () => {
          const values = [],
            names = {};
          for (const item of list.children) {
            const hex = item.querySelector(".dm-color-input").value;
            const name = item.querySelector(".dm-color-label").value.trim();
            if (values.includes(hex)) {
              message.textContent =
                "This shade is already in your palette. Choose a different shade.";
              item.querySelector(".dm-color-input").focus();
              return;
            }
            values.push(hex);
            if (name) names[hex] = name;
          }
          if (!values.length) {
            message.textContent = "Add at least one color before saving.";
            return;
          }
          save.disabled = true;
          chrome.storage.local.set(
            { customPaletteColors: values, paletteLabels: names },
            () => {
              save.disabled = false;
              if (chrome.runtime.lastError) {
                message.textContent = chrome.runtime.lastError.message;
                return;
              }
              colors = values;
              labels = names;
              document
                .querySelectorAll(".modmed-color-trigger")
                .forEach((btn) => {
                  const caption =
                    danMedColorName(btn.dataset.color, names) || "Color";
                  btn.lastElementChild.textContent = caption;
                  btn.title =
                    caption === "Color"
                      ? "Change row color"
                      : "Change row color · " + caption;
                });
              if (panel.isConnected) picker();
            },
          );
        });
        footer.append(action("dm-color-cancel", "Cancel", picker), save);
        body.replaceChildren(
          help,
          list,
          action("dm-color-add", "Add color", append),
          message,
          footer,
        );
        title("Edit palette");
        if (addNew) append();
        else list.querySelector("input[type=text]")?.focus();
      }
      picker();
      openDanMedPanel(panel, trigger, "Row color");
    },
  );
}
