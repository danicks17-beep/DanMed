"use strict";
const board = document.querySelector("#shortcutEditors");
const findCard = document.querySelector("#cardSearch");
const columns = [
  "Locations",
  "Staff",
  "Providers",
  "Attachments",
  "Fax labels",
];
const symbols = ["map-pin", "users", "stethoscope", "paperclip", "printer"];
const actions = document.createElement("div");
actions.className = "card-menu";
actions.popover = "auto";
document.body.append(actions);
let trigger;
actions.addEventListener("beforetoggle", (e) => {
  if (e.newState === "closed") trigger?.setAttribute("aria-expanded", "false");
});
actions.onkeydown = (e) => {
  const all = [...actions.querySelectorAll("button:enabled")];
  const delta = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (delta) {
    e.preventDefault();
    all[
      (all.indexOf(document.activeElement) + delta + all.length) % all.length
    ].focus();
  }
  if (e.key === "Escape") {
    actions.hidePopover();
    trigger.focus();
  }
};
actions.onfocusout = (e) => {
  if (e.relatedTarget && !actions.contains(e.relatedTarget))
    actions.hidePopover();
};
function openActions(button, options) {
  trigger = button;
  actions.replaceChildren();
  for (const [icon, label, run, disabled] of options) {
    const choice = document.createElement("button");
    choice.innerHTML = '<i data-icon="' + icon + '"></i>';
    choice.append(label);
    choice.disabled = !!disabled;
    if (icon === "trash-2") choice.className = "remove-shortcut";
    choice.onclick = () => {
      actions.hidePopover();
      button.focus({ preventScroll: true });
      run();
    };
    actions.append(choice);
  }
  actions.showPopover();
  button.setAttribute("aria-expanded", "true");
  const rect = button.getBoundingClientRect();
  actions.style.left = Math.max(6, rect.right - actions.offsetWidth) + "px";
  actions.style.top =
    Math.max(
      6,
      Math.min(rect.bottom + 4, innerHeight - actions.offsetHeight - 8),
    ) + "px";
  actions.querySelector("button:enabled").focus({ preventScroll: true });
}
function editCard(panel, mode, item, save) {
  const dialog = document.createElement("dialog");
  dialog.className = "editing";
  dialog.setAttribute("aria-labelledby", "edit-title");
  dialog.innerHTML =
    '<form><h2 id="edit-title"></h2><div class="fields"></div><div class="form-buttons"><button type="button">Cancel</button><button class="primary shortcut-edit-action">Save</button></div></form>';
  dialog.querySelector("h2").textContent =
    (item ? "Edit " : "Add ") + (mode === "fax" ? "fax label" : "shortcut");
  const fields = { label: mode === "fax" ? "Fax label" : "Button label" };
  if (mode === "standard") fields.search = "ModMed search value";
  if (mode === "attachment")
    Object.assign(fields, { title: "Document title", category: "Category" });
  for (const [name, text] of Object.entries(fields)) {
    const label = document.createElement("label");
    label.textContent = text;
    const input = document.createElement("input");
    input.required = true;
    input.name = name;
    input.value = item?.[name] || "";
    input.oninput = () => input.setCustomValidity("");
    label.append(input);
    if (name === "category") {
      const list = document.createElement("datalist");
      list.id = "categories";
      for (const value of window.DANMED_ATTACHMENT_CATEGORIES)
        list.append(new Option(value, value));
      input.setAttribute("list", list.id);
      label.append(list);
    }
    dialog.querySelector(".fields").append(label);
  }
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    if (!panel.isConnected) {
      dialog.close();
      setStatus("Shortcuts changed. Reopen the card to edit it.", true);
      return;
    }
    const updated = { ...item };
    for (const input of dialog.querySelectorAll("input")) {
      const value = input.value.trim();
      if (!value) input.setCustomValidity("Enter a value.");
      else if (
        input.name === "category" &&
        value !== item?.category &&
        !window.DANMED_ATTACHMENT_CATEGORIES.includes(value)
      )
        input.setCustomValidity("Choose a category from the list.");
      if (!input.reportValidity()) return;
      updated[input.name] = value;
    }
    if (!item && mode === "attachment")
      updated.id = "danmed-attachment-" + Date.now();
    dialog.close();
    save(updated);
  };
  panel.append(dialog);
  dialog.showModal();
}
function renderShortcutEditors() {
  actions.hidePopover();
  board.replaceChildren();
  SHORTCUT_EDITORS.forEach(
    ([key, title, description, , mode = "standard"], n) => {
      const items = shortcutLists[key];
      const fixed = mode === "attachment",
        canPin = mode === "standard";
      const panel = document.createElement("article");
      panel.className = "shortcut-editor";
      panel.dataset.editor = key;
      panel.innerHTML =
        '<div class="lane-head"><i data-icon="' +
        symbols[n] +
        '"></i><h3>' +
        columns[n] +
        '</h3><span></span><button class="add-shortcut"><i data-icon="plus"></i></button><button class="more"><i data-icon="ellipsis"></i></button></div><div class="shortcut-items"></div>';
      board.append(panel);
      const head = panel.firstChild,
        list = panel.lastChild,
        add = head.querySelector(".add-shortcut"),
        more = head.querySelector(".more");
      head.querySelector("h3").title = description;
      add.title =
        mode === "fax" ? "Add fax label" : "Add shortcut to " + columns[n];
      more.title = columns[n] + " list options";
      more.setAttribute("aria-expanded", "false");
      more.onclick = () =>
        openActions(more, [
          [
            "rotate-ccw",
            "Restore defaults",
            () => {
              if (!confirm("Restore the default " + title.toLowerCase() + "?"))
                return;
              items.splice(
                0,
                items.length,
                ...structuredClone(window.DANMED_DEFAULT_SHORTCUT_LISTS[key]),
              );
              commit(null, "Defaults restored.");
            },
          ],
        ]);
      add.onclick = () =>
        editCard(panel, mode, null, (value) => {
          items.push(value);
          commit(value, "Shortcut added.");
        });
      function commit(item, message, previousIndex = null) {
        const pageY = window.scrollY;
        saveShortcutLists(message);
        if (findCard.value) {
          findCard.value = "";
          findCard.oninput();
        } else draw();
        const row = list.children[items.indexOf(item)];
        if (row) {
          row.classList.add("moved-flash");
          let focusRow = row;
          if (previousIndex !== null) {
            // Keep the drop viewport, including any scrolling done during the drag.
            window.scrollTo({ top: pageY, behavior: "instant" });
            const rect = row.getBoundingClientRect();
            if (rect.bottom <= 0 || rect.top >= innerHeight)
              focusRow = list.children[previousIndex];
          } else row.scrollIntoView({ block: "nearest" });
          focusRow.querySelector("button").focus({ preventScroll: true });
        } else add.focus();
      }
      let source, destination, marker;
      function clearMark() {
        marker?.removeAttribute("data-edge");
        marker = null;
        destination = null;
      }
      function finish() {
        list.ondragover = list.ondrop = null;
        clearMark();
        source?.classList.remove("dragging");
        source = null;
        panel.classList.remove("receiving");
      }
      function draw() {
        finish();
        const query = findCard.value.trim().toLowerCase();
        const reorder = !fixed && !query;
        if (canPin)
          items.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
        const pinned = canPin ? items.filter((x) => x.pinned).length : 0;
        const cards = document.createDocumentFragment();
        items.forEach((item, index) => {
          const detail = fixed
            ? [item.title, item.category].join(" · ")
            : item.search || "";
          if (
            query &&
            !(item.label + " " + detail).toLowerCase().includes(query)
          )
            return;
          const first = index < pinned ? 0 : pinned,
            last = index < pinned ? pinned - 1 : items.length - 1;
          function move(to) {
            if (to === index || to < first || to > last) return;
            items.splice(index, 1);
            items.splice(to, 0, item);
            commit(
              item,
              "Moved to position " + (to + 1) + " of " + items.length + ".",
              index,
            );
          }
          const row = document.createElement("div");
          row.className = "shortcut-item";
          row.innerHTML =
            '<span class="avatar"></span><div class="card-copy"><div class="shortcut-label-display"></div><small></small></div><button class="more" aria-expanded="false"><i data-icon="ellipsis"></i></button>';
          const avatar = row.firstChild;
          avatar.setAttribute("aria-hidden", "true");
          const name = item.label || "Untitled";
          if (n === 1 || n === 2) {
            const parts = name.trim().split(/\s+/);
            avatar.textContent = (
              parts[0][0] + (parts.length > 1 ? parts.at(-1)[0] : "")
            ).toUpperCase();
            avatar.dataset.tone =
              [...name].reduce((v, c) => v + c.charCodeAt(0), 0) % 6;
          } else avatar.innerHTML = '<i data-icon="' + symbols[n] + '"></i>';
          row.querySelector(".shortcut-label-display").textContent = name;
          row.querySelector("small").textContent = detail;
          const btn = row.lastChild;
          btn.title = "Actions for " + name;
          if (canPin && item.pinned)
            btn.insertAdjacentHTML(
              "beforebegin",
              '<i data-icon="pin" title="Pinned"></i>',
            );
          btn.onclick = () => {
            const options = [
              [
                "pencil",
                "Edit",
                () =>
                  editCard(panel, mode, item, (value) => {
                    Object.assign(item, value);
                    commit(item, "Shortcut saved.");
                  }),
              ],
            ];
            if (canPin)
              options.push([
                "pin",
                item.pinned ? "Unpin" : "Pin to top",
                () => {
                  items.splice(index, 1);
                  item.pinned = !item.pinned;
                  items.splice(item.pinned ? 0 : pinned - 1, 0, item);
                  commit(
                    item,
                    item.pinned ? "Shortcut pinned." : "Shortcut unpinned.",
                    index,
                  );
                },
              ]);
            if (reorder)
              options.push(
                [
                  "arrow-up-to-line",
                  "Move to top",
                  () => move(first),
                  index === first,
                ],
                ["arrow-up", "Move up", () => move(index - 1), index === first],
                [
                  "arrow-down",
                  "Move down",
                  () => move(index + 1),
                  index === last,
                ],
                [
                  "arrow-down-to-line",
                  "Move to bottom",
                  () => move(last),
                  index === last,
                ],
              );
            options.push([
              "trash-2",
              "Remove",
              () => {
                if (confirm("Remove “" + name + "”?")) {
                  items.splice(index, 1);
                  commit(items[index] || items.at(-1), "Shortcut removed.");
                }
              },
            ]);
            openActions(btn, options);
          };
          cards.append(row);
          if (!reorder || first === last) return;
          row.draggable = true;
          row.onpointerdown = (e) => {
            if (btn.contains(e.target)) {
              row.draggable = false;
              window.addEventListener(
                "pointerup",
                () => {
                  row.draggable = true;
                },
                { once: true },
              );
            } else row.draggable = true;
          };
          row.ondragstart = (e) => {
            actions.hidePopover();
            source = row;
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", "DanMed shortcut");
            const ghost = row.cloneNode(true);
            ghost.classList.add("card-ghost");
            ghost.style.width = row.offsetWidth + "px";
            document.body.append(ghost);
            e.dataTransfer.setDragImage(ghost, -16, -8);
            setTimeout(() => {
              ghost.remove();
              if (source === row) {
                row.classList.add("dragging");
                panel.classList.add("receiving");
              }
            }, 0);
            list.ondragover = (event) => {
              event.preventDefault();
              clearMark();
              const y = event.clientY;
              const pos = [...list.children].findIndex((el) => {
                const r = el.getBoundingClientRect();
                return y < r.top + r.height / 2;
              });
              const gap = pos < 0 ? items.length : pos;
              const to = gap > index ? gap - 1 : gap;
              if (to === index || to < first || to > last) {
                event.dataTransfer.dropEffect = "none";
                return;
              }
              event.dataTransfer.dropEffect = "move";
              destination = to;
              marker = list.children[to];
              marker.dataset.edge = to < index ? "before" : "after";
            };
            list.ondrop = (event) => {
              event.preventDefault();
              const to = destination;
              finish();
              if (to !== null) move(to);
            };
          };
          row.ondragend = finish;
        });
        list.replaceChildren(cards);
        head.querySelector("span").textContent = query
          ? list.childElementCount + "/" + items.length
          : items.length;
        if (!list.childElementCount)
          list.textContent = query ? "No matches" : "No shortcuts yet";

      }
      list.ondragleave = (e) => {
        if (!list.contains(e.relatedTarget)) clearMark();
      };
      panel.redraw = draw;
      draw();
    },
  );
}
findCard.oninput = () => {
  board.querySelectorAll("article").forEach((panel) => panel.redraw());
  document.querySelector(".board-tools p").textContent = findCard.value.trim()
    ? "Clear search to reorder cards."
    : "Drag cards within a list to reorder. Use ••• to edit or move a shortcut.";
};
