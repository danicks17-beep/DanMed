'use strict';

/* Imported from ApptHighlighting.user.js; adapted for DanMed feature toggles. */
// ==UserScript==
// @name         Highlight Appointment by type
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Highlight specific appointment types (salon, laser, new patient)
// @author       Assistant
// @match        *://*/*
// @grant        none
// ==/UserScript==

// New patient

(function() {
    'use strict';

    window.DanMedCreateShortcutHeader = (title, key, kind) => {
        const header = document.createElement('div');
        header.className = 'danmed-shortcut-header';
        header.dataset.kind = kind;
        const caption = document.createElement('span');
        caption.className = 'dm-heading-name';
        caption.textContent = title;
        const count = document.createElement('span');
        count.className = 'dm-heading-count';
        count.setAttribute('aria-hidden','true');
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'dm-heading-link';
        const fixed = key === 'otcChargeShortcuts' || key === 'payerShortcuts';
        link.textContent = fixed ? 'Settings' : 'Edit';
        link.title = (fixed ? 'Open settings for ' : 'Edit ') + title + ' in DanMed (new tab)';
        link.setAttribute('aria-label',link.title);
        // Keep the native combobox focused until the click reaches this control.
        link.addEventListener('pointerdown', event => event.stopPropagation());
        link.addEventListener('mousedown', event => {
            event.preventDefault();
            event.stopPropagation();
        });
        link.addEventListener('click', async event => {
            event.preventDefault();
            event.stopPropagation();
            if (!event.isTrusted) return;
            try {
                const result = await chrome.runtime.sendMessage({type:'DANMED_OPEN_SECTION',key});
                if (result?.opened) return;
            } catch (_) { /* The extension may have been updated in this tab. */ }
            window.alert('Could not open DanMed. Refresh this ModMed tab after saving your work, or open the dashboard from the extension icon.');
        });
        header.append(caption,count,link);
        return header;
    };
    window.DanMedHeadingCount = (container, value) => {
        const count = container.querySelector('.dm-heading-count');
        if (count && count.textContent !== String(value)) count.textContent = String(value);
    };
    const targetColor = '#e6e7ff';
    const selector = '.col-md-8.appt-row-center';

    const applyRule = () => {
        if (!window.DanMedFeatureEnabled('appointmentHighlighting')) return;
        document.querySelectorAll(selector).forEach(el => {
            const divs = Array.from(el.querySelectorAll('div.ng-star-inserted'));
            const hasNewPatient = divs.some(div => {
                const span = div.querySelector('span');
                return span && span.textContent.trim() === 'New Patient';
            });

            el.classList.toggle('danmed-new-patient', hasNewPatient);
            if (hasNewPatient) {
                el.style.setProperty('background-color', targetColor, 'important');
            } else if (el.style.backgroundColor === 'rgb(230, 231, 255)') {
                el.style.removeProperty('background-color');
            }
        });
    };

    // Initial run
    applyRule();

    // Use a MutationObserver to handle dynamic content
    const observer = new MutationObserver(applyRule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
})();


// Salon & Laser


(function() {
    'use strict';

    const YELLOW_COLOR = '#fcf1d2';
    const TARGET_TYPES = ['Salon', 'Laser 30'];

    function applyStyles() {
        if (!window.DanMedFeatureEnabled('appointmentHighlighting')) return;
        const rows = document.querySelectorAll('.col-md-8.appt-row-center');

        rows.forEach(row => {
            // Check the text of the entire row (including the parent if needed)
            const parentRow = row.closest('.row.appt-row') || row.parentElement;
            const rowText = parentRow ? parentRow.innerText : row.innerText;

            // If any of our target types are found in the row text
            const isMatch = TARGET_TYPES.some(type => rowText.includes(type));

            row.classList.toggle('danmed-special-visit', isMatch);
            if (isMatch) {
                row.style.backgroundColor = YELLOW_COLOR;
            } else if (row.style.backgroundColor === 'rgb(252, 241, 210)') {
                // Optional: remove styling if the type changes (e.g., in a single-page app)
                row.style.backgroundColor = '';
            }
        });
    }

    // Run once on load
    applyStyles();

    // Set up a MutationObserver to watch for changes as the page loads new data
    const observer = new MutationObserver(() => {
        applyStyles();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

})();


/* Imported from ChargeCorrections.user.js; adapted for DanMed feature toggles. */
// ==UserScript==
// @name         OTC Product Selection
// @namespace    http://tampermonkey.net/
// @version      3.5
// @description  Performs a REAL selection of shortcuts strictly inside Product/Charge/Code dropdowns.
// @author       Assistant
// @match        *://*.modmedapp.com/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const shortcuts = [
        { label: "Pedi C", code: "NOTCPediC", price: "75.00", desc: "Pedi-C" },
        { label: "Pedi A", code: "NOTCPecliA", price: "54.00", desc: "Pedi-A" },
        { label: "No Show Fee", code: "NoShow", price: "50.00", desc: "No Show Fee" },
        { label: "Tip (for Salon or Laser)", code: "NOTCTIP", desc: "Tip" },
        { label: "Laser Package (6)", code: "NC-NOTCLS6PKG", price: "745.00", desc: "6 Laser Package" },
        { label: "Maintenance Laser Individual", code: "NC-NOTCLS50", price: "75.00", desc: "Maintenance Laser Individual" },
        { label: "Individual Laser Treatment", code: "NC-NOTCLSIND", price: "155.00", desc: "Individual Laser Treatment" },
        { label: "Clarix Flo", code: "OTCsteminj", price: "600.00", desc: "Clarix Stem Cell Injection" },    
        { label: "Neurogenx", code: "NOTCNG100", price: "54.00", desc: "Neurogenx" },  
        { label: "Shockwave (Unilateral)", code: "EPA-I", price: "300.00", desc: "Unilateral Shockwave Treatment" }, 
        { label: "Shockwave (Bilateral)", code: "BEPAT1", price: "450.00", desc: "Bilateral Shockwave Treatment" },
        { label: "PRP Injection", code: "PRPINJ2", price: "950.00", desc: "PRP Injection" },
        { label: "Selfpay Orthotic", code: "OTC-1258", price: "625.00", desc: "Selfpay Orthotic" },
        { label: "2nd Pair Orthotics", code: "OTC-1259", price: "415.00", desc: "2nd Pair Orthotics" },
        { label: "Refurbish Orthotics", code: "OTCOrtRec", price: "110", desc: "Refurbish Orthotics" },
        { label: "Post-Op Kit", code: "OTC-0010", price: "19.50", desc: "Amerigel Post-Op" },
        { label: "Clarus Antifungal Solution", code: "OTC-0071", price: "41.83", desc: "Clarus Antifungal Solution" },
        { label: "Kera Nail Gel", code: "OTC-0216", price: "53.63", desc: "Kera Nail Gel" },
        { label: "VerruStat", code: "OTC-0404", price: "34.27", desc: "VerruStat Liquid Wart Solution" },
        { label: "Tolcylen Nail Solution", code: "OTC-0028", price: "75.00", desc: "Tolcylen Nail Solution" },
        { label: "Tolcylen Soak (5 pack)", code: "OTC-0680", price: "63.28", desc: "Tolcylen Soak (5 pack)" },
        { label: "Tolcylen Soak (Small bag / 7 soaks)", code: "OTC-0368", price: "74.25", desc: "Tolcylen Soak (Small bag / 7 soaks)" },
        { label: "Tolcylen Soak (Large bag)", code: "OTC-0680", price: "97.60", desc: "Tolcylen Soak (Large bag)" },
        { label: "Kera-42 Cream", code: "OTC-0390", price: "48.26", desc: "Kera-42 Cream" },
        { label: "Clean Sweep", code: "OTC-0338", price: "17.16", desc: "Clean Sweep" },
        { label: "Kamea 20", code: "OTC-0191", price: "28.96", desc: "Kamea 20" },
        { label: "Kamea G", code: "OTC-1257", price: "28.96", desc: "Kamea G" },
        { label: "Fungi Foam", code: "OTC-0027", price: "46.12", desc: "Fungi Foam 2.5 oz" },
        { label: "CN-U Clear Nail Polish", code: "OTC-0217", price: "40.76", desc: "CN-U Clear Nail Polish" },
        { label: "Clarus Tolnaftate Cream", code: "OTC-0025", price: "46.00", desc: "Clarus Tolnaftate Cream 1%" },
        { label: "Salicylic Acid Paste", code: "General Product", price: "11.00", desc: "60% Salicylic Acid Paste" },  
        { label: "TheraNail-TF", code: "OTC-0220", price: "25.00", desc: "TheraNail-TF Dietary Supplement Pill/Tablet" },  
        { label: "NeuRx-TF", code: "OTC-0219", price: "52.00", desc: "NeuRx-TF Dietary Supplement Pill/Tablet" },  
        { label: "Redi-Thotics Comfort", code: "OTC-0533", price: "56.84", desc: "Redi-Thotics Comfort" },
        { label: "Redi-Thotics Comfort Plus", code: "OTC-0533", price: "56.84", desc: "Redi-Thotics Comfort Plus" },
        { label: "Redi-Thotics Max", code: "OTC-0533", price: "56.84", desc: "Redi-Thotics Max" },
        { label: "Redi-Thotics Flex", code: "OTC-0533", price: "56.84", desc: "Redi-Thotics Flex" },
        { label: "Redi-thotics Freedom", code: "OTC-0533", price: "56.84", desc: "Redi-thotics Freedom" },
        { label: "Redi-Thotics LoPro 3/4", code: "OTC-0533", price: "45.05", desc: "Redi-Thotics Lo Pro 3/4" },
        { label: "Redi-Thotics Slim 3/4", code: "OTC-0533", price: "45.05", desc: "Redi-Thotics Slim 3/4" },
        { label: "Foot Steps Full Length Orthotics", code: "OTC-0533", price: "42.00", desc: "Foot Steps Full Length PreFab OTC Orthotics" },  
        { label: "Foot Steps 3/4 Length Orthotics", code: "OTC-0533", price: "42.00", desc: "Foot Steps 3/4 Length PreFab OTC Orthotics" },  
        { label: "Compression Socks", code: "OTC-0078", price: "39.68", desc: "Compression Socks" },
        { label: "Jills Hammer Toe Regulator Single", code: "OTC-0053", price: "12.87", desc: "Jill's Hammer Toe Regulator Single Toe" },
        { label: "Jills Hammer Toe Regulator Double", code: "OTC-0113", price: "13.94", desc: "Jill's Hammer Toe Regulator Double Toe" },
        { label: "Jills Gels Corn Pads", code: "OTC-0084", price: "8.58", desc: "Jills Gels Corn Pads Felt 20/Bx" },
        { label: "Jills Gel Dancer Pads", code: "OTC-0292", price: "15.02", desc: "Jills Gel Dancer Pads 2/Bx" },
        { label: "Jills Gel Bunion Cushion", code: "OTC-0055", price: "12.87", desc: "Jill's Gel Bunion Cushion" },
        { label: "Jills Felt 1/4 Heel Pad J-22", code: "OTC-1256", price: "2.15", desc: "Jill's Felt Heel Pad 1/4\" J-22" },
        { label: "Jills Ball of Foot Gel Cushions", code: "OTC-0042", price: "6.44", desc: "Jill's Ball of Foot Gel Cushions" },
        { label: "Jills U-shaped Gel Callus", code: "OTC-0062", price: "12.87", desc: "Jill's U-shaped Gel Callus Cushions" },
        { label: "Jills Callus Pads 12/Bx", code: "OTC-0063", price: "7.51", desc: "Jill's Callus Pads 12/Bx" },
        { label: "Jills Gel Tailor's bunion", code: "OTC-0054", price: "12.87", desc: "Jill's Gel Tailor's bunion Pad" },
        { label: "Jills Wrap Strap 2/pkg", code: "OTC-0366", price: "12.87", desc: "Jill's Wrap Strap 2/pkg" },
        { label: "Jills Achilles Heel Pad", code: "OTC-0002", price: "46.12", desc: "Jill's Achilles Heel Pad" },
        { label: "Jills Arch Binder", code: "OTC-0037", price: "12.87", desc: "Jill's Arch Binder" },
        { label: "Jills Gel Bunion Sleeve", code: "OTC-0145", price: "33.25", desc: "Jill's Gel Bunion Sleeve" },
        { label: "Jills Large Ribbed Tubing", code: "OTC-0152", price: "30.03", desc: "Jill's Large Ribbed Tubing 2/pkg" },
        { label: "Jills Toe Buddy", code: "OTC-0345", price: "7.51", desc: "Jill's Gel Buddy Splint" },
        { label: "Jills U shaped Heel Spur", code: "OTC-0179", price: "2.15", desc: "Jill's U shaped Heel Spur" },
        { label: "Jills Felt Dancer's Pads", code: "OTC-0099", price: "2.15", desc: "Jill's Felt 1/8\" Dancer's Pads" },
        { label: "Jills U-Shaped Lesion Pads", code: "OTC-0195", price: "5.36", desc: "Jill's U-Shaped Lesion Pads" },
        { label: "Jills Kidney Moleskin", code: "OTC-0215", price: "1.77", desc: "Jill's 3 1/2 Kidney Moleskin" },
        { label: "Jills All Gel Toe Cap", code: "OTC-0006", price: "16.09", desc: "Jill's All Gel Toe Cap" },
        { label: "Curad Band Aids", code: "OTC-0045", price: "10.73", desc: "Curad Band Aids Box" },
        { label: "Medline Felt Roll", code: "OTC-0120", price: "7.51", desc: "Medline Felt Roll 1/4\"" },
        { label: "Tube Foam", code: "OTC-0376", price: "3.75", desc: "Tube Foam" },
        { label: "Podiatrists Choice", code: "OTC-0043", price: "5.79", desc: "Podiatrists Choice Cushion" },
        { label: "WonderZorb Gel Heel Cushion", code: "OTC-0092", price: "42.90", desc: "WonderZorb Gel Heel Cushion" },
        { label: "Medline Plantar Fasciitis (PF) Sleeve", code: "OTC-0257", price: "33.25", desc: "Plantar Fasciitis Sleeve" },
        { label: "Carbon Gait Plate", code: "OTC-0435", price: "78.29", desc: "Carbon Gait Plate" },
        { label: "Post Op Shoe", code: "OTC-0302", price: "30.00", desc: "Post Op Shoe" },
        { label: "TAS Toe Splint Darco", code: "OTC-0107", price: "28.96", desc: "TAS Toe Alignment Splint" }


    ];

    function isProductSelector(selectElem) {
        if (!selectElem) return false;

        // Check 1: Dedicated Product Selector component tag
        if (selectElem.closest('mmpm-charge-product-selector')) return true;

        // Check 2: Preceding label or column context
        const parentContainer = selectElem.parentElement || selectElem.closest('.form-group, td, th, div');
        if (parentContainer) {
            const labelText = parentContainer.innerText || '';
            if (labelText.includes('Product') || labelText.includes('Charge') || labelText.includes('Code')) {
                return true;
            }
        }

        // Check 3: FormControlName / Data attributes
        const input = selectElem.querySelector('input');
        if (input) {
            const attr = (input.getAttribute('formcontrolname') || input.getAttribute('data-identifier') || '').toLowerCase();
            if (attr.includes('product') || attr.includes('charge') || attr.includes('code')) return true;
        }

        return false;
    }

    function buildOtc(activeSelect) {
        const currentRow = activeSelect.closest('tr') || activeSelect.closest('.ema-form-row') || activeSelect.closest('.charge-row');
        const wrapper = document.createElement('div');
        wrapper.className = 'danmed-otc-shortcuts';

        const header = window.DanMedCreateShortcutHeader('OTC charges', 'otcChargeShortcuts', 'otc');
        wrapper.appendChild(header);

        const shortcutList = document.createElement('div');
        shortcutList.style.cssText = 'max-height: 240px; overflow-y: auto;';
        wrapper.appendChild(shortcutList);


        shortcuts.forEach(item => {
            const div = document.createElement('div');
            div.className = 'custom-shortcut-option';
            div.classList.add('danmed-shortcut-row');
            const label = document.createElement('span');
            label.className = 'danmed-shortcut-label';
            label.textContent = item.label;
            div.appendChild(label);
            div.dataset.searchText = `${item.label} ${item.code} ${item.desc}`.toLowerCase();

            div.onmousedown = (e) => {
                e.preventDefault();
                e.stopPropagation();

                const input = searchInput(activeSelect);
                if (input) {
                    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
                    nativeInputValueSetter.call(input, item.code);

                    input.dispatchEvent(new Event('input', { bubbles: true }));
                    input.dispatchEvent(new Event('change', { bubbles: true }));

                    // --- IMPROVED SELECTION LOGIC ---
                    const startTime = Date.now();
                    const maxWait = 2000; // Wait up to 2 seconds for search results

                    const attemptSelection = () => {
                        // Find native options (excluding our custom shortcuts)
                        const currentPanel = livePanel(activeSelect);
                        if (!currentPanel || searchInput(activeSelect)?.value !== item.code) return;
                        const options = Array.from(currentPanel.querySelectorAll(':is(.scroll-host,.ng-dropdown-panel-items) .ng-option:not(.custom-shortcut-option)'));
                        // Look for a match on the code or description
                        const target = options.find(opt =>
                            opt.innerText.trim().includes(item.code) ||
                            opt.innerText.trim().includes(item.desc)
                        );

                        if (target) {
                            target.click();
                            // Final sync: ensure description/charge are set after selection completes
                            setTimeout(() => {
                                if (currentRow) {
                                    updateInputInRow(currentRow, 'description', item.desc);
                                    updateInputInRow(currentRow, 'actual-amount', item.price);
                                    updateInputInRow(currentRow, 'original-amount', item.price);
                                    updateInputInRow(currentRow, 'unit-charge', item.price);
                                }
                            }, 100);
                        } else if (Date.now() - startTime < maxWait) {
                            // If not found yet, wait 50ms and try again
                            setTimeout(attemptSelection, 50);
                        } else {
                            // Fallback if search fails entirely
                            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
                        }
                    };

                    attemptSelection();
                }
            };

            shortcutList.appendChild(div);
        });

        return wrapper;
    }

    function updateInputInRow(rowElement, identifier, val) {
        if (!val || !rowElement) return;

        const el = rowElement.querySelector(`input[data-identifier="${identifier}"], input[formcontrolname="${identifier}"], input[name*="${identifier}"]`);
        if (el) {
            const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
            nativeSetter.call(el, val);
            ['input', 'change', 'blur'].forEach(ev => el.dispatchEvent(new Event(ev, { bubbles: true })));
        }
    }

    // Pair each open ng-select with its own live panel. Angular can detach the
    // panel to document.body or replace the input without closing the control.
    const mounted = new Map();
    const remembered = new WeakMap();
    function searchInput(select) {
      const selector = 'input:not([type]),input[type=text],input[type=search]';
      if (document.activeElement?.matches(selector) && select.contains(document.activeElement))
        return document.activeElement;
      const candidates = [...select.querySelectorAll(selector)];
      return candidates.find((el) => el.getClientRects().length && !el.disabled) || candidates[0];
    }
    function panelFor(select, panels, selects) {
      const input = searchInput(select);
      for (const owner of [input, select, select.querySelector('[role=combobox]')]) {
        for (const attr of ['aria-controls', 'aria-owns']) {
          for (const id of (owner?.getAttribute(attr) || '').split(/\s+/).filter(Boolean)) {
            const el = document.getElementById(id);
            const panel = el?.closest('ng-dropdown-panel') || el?.querySelector('ng-dropdown-panel');
            if (panel && panels.includes(panel)) return panel;
          }
        }
      }
      const nested = panels.find((panel) => panel.closest('ng-select') === select);
      if (nested) return nested;
      const detached = panels.filter((panel) => !panel.closest('ng-select'));
      const visible = detached.filter((panel) => panel.getClientRects().length);
      const open = selects.filter((el) => el.getClientRects().length);
      if (visible.length === 1 && open.length === 1 && open[0] === select) return visible[0];
      if (detached.length === 1 && selects.length === 1) return detached[0];
      return null;
    }
    function livePanel(select) {
      const selects = [...document.querySelectorAll('ng-select.ng-select-opened')];
      if (!selects.includes(select)) return null;
      return panelFor(select, [...document.querySelectorAll('ng-dropdown-panel')], selects);
    }
    function identify(select) {
      if (select.closest('ema-staff-or-group-tasks-select')) return 'taskStaffShortcuts';
      if (select.closest('ema-staff-or-group-select')) return 'staffShortcuts';
      const input = searchInput(select);
      const hint = [
        select.querySelector('.ng-placeholder')?.textContent,
        select.getAttribute('placeholder'),
        input?.placeholder,
        input?.getAttribute('aria-label'),
      ].join(' ');
      const label = select.closest('.form-group')?.querySelector('label')?.textContent || '';
      for (const text of [hint, label]) {
        if (/\blocation\b/i.test(text)) return 'locationShortcuts';
        if (/\bprovider\b/i.test(text)) return 'providerShortcuts';
      }
      if (isProductSelector(select)) return 'otcChargeShortcuts';
      // A selected value can hide the placeholder during a redraw.
      return hint.trim() || label.trim() ? null : remembered.get(select);
    }
    function choose(select, item) {
      const input = searchInput(select);
      if (!input || !item.search?.trim()) return;
      input.focus();
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.value = item.search;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      let attempts = 0;
      const timer = setInterval(() => {
        const panel = livePanel(select);
        if (!panel || searchInput(select)?.value !== item.search || ++attempts > 30) {
          clearInterval(timer);
          return;
        }
        const target = [
          ...panel.querySelectorAll(':is(.scroll-host,.ng-dropdown-panel-items) .ng-option'),
        ].find(
          (option) =>
            !option.closest('[data-danmed-list]') &&
            option.innerText.toLowerCase().includes(item.search.toLowerCase()),
        );
        if (!target) return;
        clearInterval(timer);
        target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
        target.click();
      }, 100);
    }
    function buildList(select, kind) {
      const key = kind === 'taskStaffShortcuts' ? 'staffShortcuts' : kind;
      const title = {
        locationShortcuts: 'Location',
        staffShortcuts: 'Staff',
        providerShortcuts: 'Provider',
      }[key];
      const list = document.createElement('div');
      list.className = key === 'locationShortcuts' ? 'custom-location-shortcuts' : 'custom-staff-shortcuts';
      list.style.cssText = 'max-height:min(400px,40vh);overflow-y:auto';
      list.append(window.DanMedCreateShortcutHeader(title + ' shortcuts',key,title.toLowerCase()));
      const items = window.DanMedGetShortcutList(key, window.DANMED_DEFAULT_SHORTCUT_LISTS[key]);
      for (const item of window.DanMedSortShortcuts(items)) {
        const row = document.createElement('div');
        row.className = 'custom-shortcut-item danmed-shortcut-row';
        row.dataset.searchText = [item.label, item.search].join(' ');
        const caption = document.createElement('span');
        caption.textContent = item.label;
        row.append(caption, window.DanMedCreatePinButton(key, item));
        row.addEventListener('mousedown', (e) => e.preventDefault());
        row.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          choose(select, item);
        };
        list.append(row);
      }
      return list;
    }
    function mount(select, panel, host, kind) {
      const otc = kind === 'otcChargeShortcuts';
      const list = otc ? buildOtc(select) : buildList(select, kind);
      list.dataset.danmedList = kind;
      const viewport = otc ? list.lastElementChild : list;
      const empty = document.createElement('div');
      empty.className = otc ? 'danmed-otc-search-empty' : 'danmed-staff-search-empty';
      empty.textContent = otc ? 'No matching OTC shortcuts' : 'No matching shortcuts';
      viewport.append(empty);
      const rows = [...list.querySelectorAll('.danmed-shortcut-row')].map((el) => [
        el,
        normalize(el.dataset.searchText),
      ]);
      let anchor = host;
      while (anchor && anchor.parentElement !== panel) anchor = anchor.parentElement;
      panel.insertBefore(list, anchor || panel.firstChild);
      const state = { select, panel, host, kind, list, viewport, empty, rows };
      mounted.set(panel, state);
      return state;
    }
    function normalize(value) {
      return String(value || '')
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .trim();
    }
    function filter(state) {
      const query = normalize(searchInput(state.select)?.value);
      if (state.query === query) return;
      state.query = query;
      const words = query.split(/\s+/);
      let count = 0;
      for (const [el, text] of state.rows) {
        const match = words.every((word) => text.includes(word));
        el.style.display = match ? '' : 'none';
        if (match) count++;
      }
      state.empty.style.display = count ? 'none' : '';
      window.DanMedHeadingCount(state.list,count);
      state.viewport.scrollTop = 0;
    }
    function refresh() {
      const selects = [...document.querySelectorAll('ng-select.ng-select-opened')];
      if (!selects.length && !mounted.size) return;
      const panels = [...document.querySelectorAll('ng-dropdown-panel')];
      const used = new Set();
      for (const select of selects) {
        const panel = panelFor(select, panels, selects);
        if (!panel || used.has(panel)) continue;
        const kind = identify(select);
        if (!kind || !window.DanMedFeatureEnabled(kind)) continue;
        remembered.set(select, kind);
        const host = panel.querySelector('.scroll-host') || panel.querySelector('.ng-dropdown-panel-items');

        used.add(panel);
        let state = mounted.get(panel);
        if (
          !state ||
          state.kind !== kind ||
          state.select !== select ||
          state.host !== host ||
          !state.list.isConnected ||
          state.list.parentElement !== panel ||
          !state.empty.isConnected ||
          state.rows.some(([el]) => !el.isConnected)
        ) {
          state?.list.remove();
          state = mount(select, panel, host, kind);
        }
        filter(state);
      }
      for (const [panel, state] of mounted) {
        if (!used.has(panel)) {
          if (!selects.includes(state.select)) remembered.delete(state.select);
          state.list.remove();
          mounted.delete(panel);
        }
      }
    }
    let pending = false;
    function schedule() {
      if (pending) return;
      pending = true;
      queueMicrotask(() => {
        pending = false;
        refresh();
      });
    }
    for (const type of ['input', 'change', 'focusin', 'compositionend', 'search']) {
      document.addEventListener(
        type,
        (e) => {
          if (e.target.closest?.('ng-select')) schedule();
        },
        true,
      );
    }
    window.addEventListener('danmed-shortcuts-updated', () => {
      for (const state of mounted.values()) state.list.remove();
      mounted.clear();
      schedule();
    });
    new MutationObserver((records) => {
      if (
        mounted.size ||
        records.some(
          (r) =>
            r.target.closest?.('ng-select,ng-dropdown-panel') ||
            [...r.addedNodes].some(
              (n) =>
                n.matches?.('ng-select,ng-dropdown-panel') ||
                n.querySelector?.('ng-select.ng-select-opened,ng-dropdown-panel'),
            ),
        )
      )
        schedule();
    }).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-controls', 'aria-owns', 'aria-expanded', 'placeholder'],
    });
    // Some Angular controls clear the input by assigning .value without firing an event.
    setInterval(refresh, 350);
    schedule();
})();


/* Imported from InsPayerShortcuts.user.js; adapted for DanMed feature toggles. */
// ==UserScript==
// @name         Insurance Payer Shortcuts
// @namespace    http://tampermonkey.net/
// @version      1.1
// @description  Grouped Insurance Shortcuts with Headers
// @author       Assistant
// @match        https://usfas.modmedapp.com/ema/web/practice/staff/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const DEFAULT_PAYER_SHORTCUT_GROUPS = window.DANMED_DEFAULT_SHORTCUT_LISTS.payerShortcuts;
    let shortcutGroups = window.DanMedGetShortcutList('payerShortcuts', DEFAULT_PAYER_SHORTCUT_GROUPS);
    window.addEventListener('danmed-shortcuts-updated', () => {
        shortcutGroups = window.DanMedGetShortcutList('payerShortcuts', DEFAULT_PAYER_SHORTCUT_GROUPS);
        document.getElementById('payer-shortcuts-container')?.remove();
    });

    function injectShortcuts() {
        if (!window.DanMedFeatureEnabled('payerShortcuts')) return;
        const payerSelector = document.querySelector('payer-selector#payerSelector');
        if (payerSelector && !document.getElementById('payer-shortcuts-container')) {
            payerSelector.style.display = 'block';

            const container = document.createElement('div');
            container.id = 'payer-shortcuts-container';
            container.style.cssText = 'margin-top: 10px; width: 100%; padding: 8px;';

            container.append(window.DanMedCreateShortcutHeader('Insurance payers','payerShortcuts','payer'));
            shortcutGroups.forEach(group => {
                // 1. Create Header
                const header = document.createElement('div');
                header.className = 'dm-payer-category';
                header.textContent = group.category;
                container.appendChild(header);

                // 2. Create Button Row
                const row = document.createElement('div');
                row.style.cssText = 'display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px;';

                group.items.forEach(item => {
                    const btn = document.createElement('button');
                    btn.innerText = item.label;
                    btn.className = 'btn btn-xs btn-default danmed-payer-shortcut';
                    btn.dataset.shortcutLabel = item.label || '';
                    btn.dataset.shortcutSearch = item.search || '';
                    btn.type = 'button';
                    btn.onclick = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const toggle = payerSelector.querySelector('.ui-select-toggle');
                        if (toggle) toggle.click();

                        setTimeout(() => {
                            const searchInput = payerSelector.querySelector('input[type="search"]');
                            if (searchInput) {
                                searchInput.value = item.search;
                                searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                                searchInput.dispatchEvent(new Event('change', { bubbles: true }));

                                let attempts = 0;
                                const check = setInterval(() => {
                                    const choices = payerSelector.querySelectorAll('.ui-select-choices-row');
                                    if (choices.length > 0) {
                                        let targetChoice;
                                        if (item.targetIndex !== undefined) {
                                            targetChoice = choices[item.targetIndex];
                                        } else {
                                            for (let choice of choices) {
                                                if (choice.innerText.includes(item.search)) {
                                                    targetChoice = choice;
                                                    break;
                                                }
                                            }
                                        }
                                        if (targetChoice) {
                                            clearInterval(check);
                                            const inner = targetChoice.querySelector('.ui-select-choices-row-inner') || targetChoice;
                                            ['mousedown', 'mouseup', 'click'].forEach(type => {
                                                inner.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
                                            });
                                            return;
                                        }
                                    }
                                    if (++attempts > 40) clearInterval(check);
                                }, 200);
                            }
                        }, 200);
                    };
                    row.appendChild(btn);
                });
                container.appendChild(row);
            });
            payerSelector.appendChild(container);

        }
        filterPayers();
    }
    function filterPayers(){
        const container=document.getElementById('payer-shortcuts-container');
        if(!container)return;
        const owner=container.parentElement;
        const field=owner.contains(document.activeElement) && document.activeElement.matches('input') ? document.activeElement :
          owner.querySelector('input[type=search]') || owner.querySelector('input[role=combobox],input:not([type=hidden])');
        const query=(field?.value||'').toLowerCase().trim();
        if(container.dataset.lastQuery===query)return;
        container.dataset.lastQuery=query;
        const words=query.split(/\s+/);
        let count=0;
        for(const header of container.querySelectorAll('.dm-payer-category')){
            const group=header.nextElementSibling;
            let visible=false;
            for(const btn of group.querySelectorAll('button[data-shortcut-label]')){
                const text=[btn.dataset.shortcutLabel,btn.dataset.shortcutSearch].join(' ').toLowerCase();
                const matches=words.every(word=>text.includes(word));
                btn.style.display=matches?'':'none';
                if(matches) count++;
                visible ||= matches;
            }
            header.style.display=visible?'':'none';
            group.style.display=visible?'flex':'none';
        }
        window.DanMedHeadingCount(container,count);
    }
    for(const type of ['input','change','search']){
        document.addEventListener(type,e=>{
            if(e.target.closest?.('payer-selector#payerSelector'))filterPayers();
        },true);
    }
    const observer = new MutationObserver(injectShortcuts);
    observer.observe(document.body, { childList: true, subtree: true });
    injectShortcuts();
})();


// Fax task details are free text. Keep the user's choices independent of
// the names, order and number of entries in the native typeahead.
(function faxLabels() {
  const selector = 'input[data-identifier="create-task-details"]';
  const nativeSelector =
    'typeahead-container,ngb-typeahead-window,[role="listbox"]';
  const originalNames = new Set([
    "additional testing",
    "benign",
    "discuss at follow-up",
    "follow-up appt",
    "normal",
    "no further treatment",
    "pcp",
    "procedure",
    "referring provider",
    "results",
  ]);
  let field,
    menu,
    options,
    index,
    filtering = false,
    selected = false,
    originalAttrs;
  const hidden = new Set();
  function labels() {
    const entries = window.DanMedGetShortcutList(
      "faxLabels",
      window.DANMED_DEFAULT_SHORTCUT_LISTS.faxLabels,
    );
    return [
      ...new Set(
        entries
          .map((item) =>
            typeof item?.label === "string" ? item.label.trim() : "",
          )
          .filter(Boolean),
      ),
    ];
  }
  function inFaxContext(input) {
    return (
      /(?:^|[\/#])fax(?:es)?(?:[\/?#-]|$)/i.test(
        location.pathname + location.hash,
      ) ||
      !!input.closest(
        'ema-fax,ema-faxes,[data-identifier*="fax" i],[class*="fax-" i],[class*="-fax" i]',
      ) ||
      /\bfax(?:es)?\b/i.test(
        input
          .closest("[role=dialog],.modal")
          ?.querySelector("h1,h2,h3,.modal-title")?.textContent || "",
      )
    );
  }
  function looksLikeFaxList(list) {
    return (
      [...list.querySelectorAll("li,[role=option]")].filter((el) =>
        originalNames.has(el.textContent.toLowerCase().trim()),
      ).length >= 2
    );
  }
  function linked(input, list) {
    return ["aria-controls", "aria-owns"].some((attr) =>
      (input.getAttribute(attr) || "").split(/\s+/).some((id) => {
        const target = document.getElementById(id);
        return (
          target &&
          (list === target || list.contains(target) || target.contains(list))
        );
      }),
    );
  }
  function nativeLists(input) {
    return [...document.querySelectorAll(nativeSelector)].filter(
      (el) =>
        el !== menu &&
        !el.closest(".danmed-fax-menu") &&
        !el.contains(input) &&
        !el.parentElement.closest(nativeSelector),
    );
  }
  function suppressNative() {
    if (!field) return;
    for (const el of hidden) if (!el.isConnected) hidden.delete(el);
    const lists = nativeLists(field);
    const typeaheads = lists.filter(
      (el) =>
        el.matches("typeahead-container,ngb-typeahead-window") &&
        el.getClientRects().length,
    );
    for (const el of lists) {
      if (hidden.has(el)) continue;
      if (
        linked(field, el) ||
        (originalAttrs["aria-controls"] && el.contains(document.getElementById(originalAttrs["aria-controls"]))) ||
        
        (el.matches("typeahead-container,ngb-typeahead-window") &&
          (looksLikeFaxList(el) ||
            field.parentElement.contains(el) ||
            (typeaheads.length === 1 && inFaxContext(field))))
      ) {
        el.classList.add("danmed-fax-native");
        hidden.add(el);
      }
    }
  }
  function close() {
    if (!field) return;
    for (const el of hidden) el.classList.remove("danmed-fax-native");
    hidden.clear();
    for (const [key, value] of Object.entries(originalAttrs)) {
      if (value === null) field.removeAttribute(key);
      else field.setAttribute(key, value);
    }
    menu.remove();
    field = menu = null;
  }
  function position() {
    if (!field) return;
    if (!field.isConnected || !field.getClientRects().length) {
      close();
      return;
    }
    const rect = field.getBoundingClientRect();
    const width = Math.min(innerWidth - 24, Math.max(260, rect.width));
    const below = innerHeight - rect.bottom - 14;
    const above = rect.top - 14;
    const up = below < 260 && above > below;
    menu.style.width = width + "px";
    menu.style.maxHeight =
      Math.max(72, Math.min(410, up ? above : below)) + "px";
    menu.style.left =
      Math.max(8, Math.min(rect.left, innerWidth - width - 10)) + "px";
    menu.style.top =
      Math.max(6, up ? rect.top - menu.offsetHeight - 4 : rect.bottom + 4) +
      "px";
  }
  function highlight(next) {
    options[index]?.setAttribute("aria-selected", "false");
    index = next;
    const option = options[index];
    if (!option) {
      field.removeAttribute("aria-activedescendant");
      return;
    }
    option.setAttribute("aria-selected", "true");
    field.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView({ block: "nearest" });
  }
  function commit(text) {
    if (!field || !window.DanMedFeatureEnabled("faxOptionRenaming")) return;
    const input = field;
    selected = true;
    try {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.blur();
      close();
    } finally {
      selected = false;
    }
  }
  function render() {
    const words = filtering
      ? field.value.trim().toLowerCase().split(/\s+/)
      : [];
    const visible = labels().filter((name) =>
      words.every((word) => name.toLowerCase().includes(word)),
    );
    const head = window.DanMedCreateShortcutHeader("Fax labels","faxLabels","fax");
    window.DanMedHeadingCount(head,visible.length);
    menu.replaceChildren(head);
    options = visible.map((name, i) => {
      const item = document.createElement("div");
      item.className = "danmed-shortcut-row";
      item.id = "danmed-fax-option-" + i;
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", "false");
      item.textContent = name;
      item.addEventListener("click", () => commit(name));
      menu.append(item);
      return item;
    });
    index = -1;
    field.removeAttribute("aria-activedescendant");
    if (!options.length) {
      const empty = document.createElement("div");
      empty.className = "danmed-staff-search-empty";
      empty.textContent = "No matching labels. You can keep your own text.";
      menu.append(empty);
    }
    menu.scrollTop = 0;
    position();
  }
  function open(input, search) {
    if (
      selected ||
      !input?.matches?.(selector) ||
      document.activeElement !== input || !input.getClientRects().length ||
      input.disabled ||
      input.readOnly ||
      !window.DanMedFeatureEnabled("faxOptionRenaming") ||
      !labels().length
    )
      return;
    if (field !== input) {
      close();
      if (
        !inFaxContext(input) &&
        !nativeLists(input).some(
          (el) =>
            (linked(input, el) ||
              el.matches("typeahead-container,ngb-typeahead-window")) &&
            looksLikeFaxList(el),
        )
      )
        return;
      field = input;
      menu = document.createElement("div");
      menu.id = "danmed-fax-labels";
      menu.className = "danmed-fax-menu";
      menu.setAttribute("role", "listbox");
      menu.setAttribute("aria-label", "Fax labels");
      menu.addEventListener("mousedown", (e) => e.preventDefault());
      originalAttrs = Object.fromEntries(
        ["aria-controls", "aria-expanded", "aria-activedescendant"].map(
          (key) => [key, field.getAttribute(key)],
        ),
      );
      document.body.append(menu);
      suppressNative();
      field.setAttribute("aria-controls", menu.id);
      field.setAttribute("aria-expanded", "true");
    }
    filtering = search;
    render();
  }
  document.addEventListener("focusin", (e) => open(e.target, false), true);
  document.addEventListener(
    "click",
    (e) => {
      if (e.target !== field) open(e.target, false);
    },
    true,
  );
  document.addEventListener("input", (e) => open(e.target, true), true);
  document.addEventListener(
    "focusout",
    (e) => {
      if (e.target === field) close();
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (field && e.target !== field && !menu.contains(e.target)) field.blur();
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.target !== field || !field || e.isComposing) return;
      if (!["ArrowDown", "ArrowUp", "Escape", "Enter", "Tab"].includes(e.key))
        return;
      e.stopImmediatePropagation();
      if (e.key === "Tab") return;
      e.preventDefault();
      if (e.key === "Escape") {
        field.blur();
        return;
      }
      if (e.key === "Enter") {
        if (options[index]) commit(options[index].textContent);
        else if (filtering && options.length === 1)
          commit(options[0].textContent);
        else field.blur();
        return;
      }
      if (options.length)
        highlight(
          index < 0
            ? e.key === "ArrowDown"
              ? 0
              : options.length - 1
            : (index + (e.key === "ArrowDown" ? 1 : -1) + options.length) %
                options.length,
        );
    },
    true,
  );
  new MutationObserver(() => {
    if (field) {
      if (!field.isConnected || !menu.isConnected || document.activeElement !== field) {
        close();
        return;
      }
      suppressNative();
    } else if (document.activeElement?.matches(selector))
      open(document.activeElement, Boolean(document.activeElement.value));
  }).observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  window.addEventListener("resize", position);
  window.addEventListener(
    "scroll",
    (e) => {
      if (!menu?.contains(e.target)) position();
    },
    true,
  );
  window.addEventListener("hashchange", close);
  function refresh() {
    const input = document.activeElement;
    const search = !!field && filtering;
    close();
    open(input, search);
  }
  window.addEventListener("danmed-shortcuts-updated", refresh);
  window.addEventListener("danmed-settings-updated", refresh);
  refresh();
})();


/* Imported from SelfPay.user.js; adapted for DanMed feature toggles. */
// ==UserScript==
// @name        Self Pay Charges Auto Override
// @namespace   Violentmonkey Scripts
// @icon        https://usfas.modmedapp.com/ema/static/images/favicon.ico
// @version     1.1.0
// @description  Clicks Override Bill and applies price map only if Provider Fee Schedule is set to Self Pay Fee Schedule Oct 2025, skipping if already overridden unless new CPT codes are detected.
// @match       https://usfas.modmedapp.com/ema/web/practice/staff/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
 
(function() {
    'use strict';
 
    // CPT Code to Charge Map
    const CHARGE_MAP = {
        '10061': '200.00', '10120': '100.00', '10121': '200.00', '10140': '200.00',
        '10160': '100.00', '11042': '130.00', '11043': '100.00', '11044': '150.00',
        '11045': '75.00',  '11046': '0.00',   '11047': '0.00',   '11055': '0.00',
        '11056': '75.00',  '11057': '157.72', '11100': '203.24', '11101': '63.36',
        '11104': '200.00', '11300': '192.92', '11301': '235.02', '11305': '203.76',
        '11306': '238.66', '11307': '279.24', '11400': '242.82', '11401': '296.60',
        '11402': '329.18', '11403': '380.36', '11420': '245.48', '11421': '309.94',
        '11422': '348.64', '11423': '396.92', '11426': '658.60', '11600': '382.20',
        '11601': '445.00', '11603': '547.26', '11620': '384.14', '11621': '446.94',
        '11719': '27.58',  '11720': '63.66',  '11721': '88.70',  '11730': '250.00',
        '11732': '63.78',  '11740': '1035.52','11750': '250.00', '11755': '238.12',
        '11900': '106.72', '12001': '175.52', '12002': '215.14', '12020': '572.66',
        '12031': '488.16', '12032': '585.98', '12041': '489.88', '13160': '1578.36',
        '14040': '1478.10','15002': '684.40', '15004': '783.32', '15271': '292.68',
        '15273': '609.26', '15275': '307.60', '15277': '668.64', '17000': '126.52',
        '17003': '11.62',  '17110': '150.00', '17111': '0.00',   '17250': '163.84',
        '20005': '610.54', '20225': '809.66', '20550': '60.00',  '20551': '60.00',
        '20552': '60.00',  '20600': '50.00',  '20604': '590.00', '20605': '124.00',
        '20606': '124.00', '20612': '120.56', '20670': '712.40', '20680': '1198.38',
        '20690': '1179.68','20694': '834.32', '20900': '790.14', '27603': '1043.36',
        '27613': '492.38', '27630': '1077.50','27650': '1300.98','27654': '1420.00',
        '27658': '736.10', '27659': '0.00',   '27664': '711.68', '27685': '1299.44',
        '27687': '904.40', '27695': '968.58', '27698': '1264.58','27703': '2077.70',
        '27750': '674.38', '27752': '1051.28','27760': '650.96', '27762': '938.32',
        '27786': '613.32', '27788': '832.20', '27808': '650.72', '27810': '918.88',
        '27816': '636.82', '27818': '954.24', '27829': '1406.70','28001': '551.72',
        '28002': '876.52', '28010': '460.72', '28011': '626.82', '28020': '985.00',
        '28035': '2047.00','28039': '979.30', '28043': '775.80', '28045': '687.62',
        '28047': '2075.20','28060': '1019.66','28080': '1037.42','28090': '921.98',
        '28108': '325.00', '28110': '910.28', '28112': '0.00',   '28113': '1160.50',
        '28118': '1183.74','28119': '1035.64','28120': '1336.06','28122': '1177.98',
        '28124': '946.12', '28126': '774.02', '28153': '814.72', '28160': '819.16',
        '28200': '973.34', '28208': '949.36', '28220': '0.00',   '28232': '758.84',
        '28234': '806.28', '28238': '0.00',   '28250': '1145.38','28270': '972.42',
        '28272': '771.10', '28285': '1060.52','28288': '1256.38','28289': '1598.60',
        '28291': '1353.64','28292': '1018.04','28295': '1000.00','28296': '1959.58',
        '28297': '1759.58','28298': '1660.40','28299': '1246.34','28307': '1194.88',
        '28308': '1122.84','28310': '1080.16','28313': '1033.90','28315': '951.96',
        '28400': '482.98', '28405': '762.40', '28430': '466.66', '28435': '711.54',
        '28450': '414.22', '28470': '426.72', '28475': '505.32', '28476': '719.92',
        '28485': '1092.74','28490': '277.12', '28495': '348.46', '28510': '237.22',
        '28515': '319.12', '28530': '225.76', '28540': '382.72', '28555': '0.00',
        '28630': '306.86', '28635': '345.34', '28660': '233.16', '28665': '303.36',
        '28675': '1122.50','28730': '1457.46','28740': '1655.80','28750': '1572.18',
        '28760': '1547.28','28805': '1442.88','28810': '850.42', '28820': '1101.58',
        '28825': '1052.90','29405': '154.24', '29425': '148.34', '29445': '255.96',
        '29515': '138.32', '29540': '55.96',  '29550': '37.26',  '29580': '122.60',
        '29581': '173.28', '29799': '0.00',   '29893': '1254.52','29898': '1117.40',
        '36415': '0.00',   '64450': '90.00',  '64455': '95.68',  '64632': '172.90',
        '64640': '481.00', '64722': '0.00',   '73600': '60.30',  '73610': '66.40',
        '73620': '50.00',  '73630': '75.00',  '73650': '75.00',  '76881': '149.82',
        '76882': '110.18', '76942': '111.64', '93923': '252.46', '97033': '40.80',
        '97035': '28.46',  '97110': '60.42',  '97112': '69.40',  '97116': '59.76',
        '97140': '55.62',  '97161': '168.56', '97162': '168.56', '97163': '168.56',
        '97530': '77.16',  '97597': '187.00', '97598': '75.00',  '97605': '0.00',
        '97750': '0.00',   '99201': '0.00',   '99202': '140.00', '99203': '150.00',
        '99204': '200.00', '99211': '100.00', '99212': '100.00', '99213': '100.00',
        '99214': '100.00', '99242': '0.00',   '99243': '0.00',   'A5500': '150.00',
        'A5512': '52.00',  'A5513': '86.00',  'A5514': '86.00',  'A6212': '65.00',
        'E0114': '0.00',   'G0127': '0.00',   'J0702': '0.00',   'J1030': '0.00',
        'J1100': '0.00',   'J3301': '0.00',   'L1902': '87.00',  'L1906': '60.00',
        'L1907': '100.00', 'L1932': '100.00', 'L1940': '475.00', 'L1951': '825.00',
        'L1960': '65.00',  'L1970': '500.00', 'L1971': '175.00', 'L2210': '22.50',
        'L2275': '0.00',   'L2330': '250.00', 'L2820': '100.00', 'L3000': '312.50',
        'L3010': '220.50', 'L3260': '30.00',  'L4210': '75.00',  'L4350': '100.00',
        'L4360': '225.00', 'L4361': '225.00', 'L4387': '150.00', 'L4396': '180.00',
        'L4397': '60.00',  'L5000': '450.00', 'Q4038': '82.00',  'Q4131': '300.00',
        'Q4180': '344.50', 'S0395': '40.00'
    };
 
    let hasClicked = false;
    let hasOverridden = false;
 
    function isSelfPayFeeSchedule(doc) {
        return doc.body && doc.body.innerText.includes('Self Pay Fee Schedule Oct 2025');
    }
 
    function isAlreadyOverridden(doc) {
        return doc.body && doc.body.innerText.includes('This bill has been overridden');
    }
 
    // Checks if any CPT listed on the page does NOT match the expected mapped price
    function hasUnprocessedCPTCodes(doc) {
        const rows = Array.from(doc.querySelectorAll('table tbody tr'));
 
        return rows.some(row => {
            const rowText = row.innerText || '';
 
            // Check row against mapped CPT keys
            for (const cpt in CHARGE_MAP) {
                if (rowText.includes(cpt)) {
                    const expectedPrice = CHARGE_MAP[cpt];
                    // If row lacks the mapped target price, it is an unprocessed code
                    if (!rowText.includes(`$${expectedPrice}`)) {
                        return true;
                    }
                }
            }
            return false;
        });
    }
 
    function setNativeValue(element, value) {
        const valueSetter = Object.getOwnPropertyDescriptor(element, 'value')?.set;
        const prototypeSetter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set;
 
        if (prototypeSetter && valueSetter !== prototypeSetter) {
            prototypeSetter.call(element, value);
        } else if (valueSetter) {
            valueSetter.call(element, value);
        } else {
            element.value = value;
        }
    }
 
    function triggerClick(element) {
        ['mousedown', 'mouseup', 'click'].forEach(eventType => {
            element.dispatchEvent(new MouseEvent(eventType, {
                bubbles: true,
                cancelable: true,
                view: window
            }));
        });
    }
 
    function clickOverrideButton(doc) {
        const buttons = Array.from(doc.querySelectorAll('button, input[type="button"], input[type="submit"], a.btn'));
        const overrideBtn = buttons.find(btn => btn.textContent.trim().includes('Override Code') || btn.value?.includes('Override Code'));
 
        if (overrideBtn) {
            overrideBtn.click();
            hasOverridden = true;
        }
    }
 
    function attemptOverride(doc) {
        if (hasClicked || !isSelfPayFeeSchedule(doc)) return;
 
        // Support both initial override and editing an existing override when new charges appear
        const overrideBtn = doc.querySelector('[data-identifier="visitOverviewOverrideBillButton"]') ||
                            Array.from(doc.querySelectorAll('a, span, button')).find(
                                el => el.textContent.trim() === 'Override Bill' || el.textContent.trim() === 'Edit Overridden Bill'
                            );
 
        if (overrideBtn) {
            hasClicked = true;
            overrideBtn.focus();
            triggerClick(overrideBtn);
        }
    }
 
    function processDocument(doc) {
        if (hasOverridden || !isSelfPayFeeSchedule(doc)) return;
 
        const rows = doc.querySelectorAll('table tbody tr');
        let valueUpdated = false;
 
        rows.forEach(row => {
            const codeInput = row.querySelector('input[data-identifier="override-bill-cpt-code"]');
            if (!codeInput) return;
 
            const currentCode = codeInput.value.trim();
 
            if (CHARGE_MAP[currentCode]) {
                const newCharge = CHARGE_MAP[currentCode];
                const chargeInput = row.querySelector('input[data-identifier="override-bill-cpt-charge"]');
 
                if (chargeInput && chargeInput.value !== newCharge) {
                    setNativeValue(chargeInput, newCharge);
                    chargeInput.dispatchEvent(new Event('input', { bubbles: true }));
                    chargeInput.dispatchEvent(new Event('change', { bubbles: true }));
                    chargeInput.dispatchEvent(new Event('blur', { bubbles: true }));
                    valueUpdated = true;
                }
            }
        });
 
        if (valueUpdated) {
            setTimeout(() => {
                clickOverrideButton(doc);
            }, 500);
        }
    }
 
    function runAllChecks() {
        if (!window.DanMedFeatureEnabled('selfPayOverrides')) return;
        const docs = [document];
        const iframes = document.querySelectorAll('iframe');
        iframes.forEach(iframe => {
            try {
                if (iframe.contentDocument) docs.push(iframe.contentDocument);
            } catch (e) {
                // Cross-origin iframe bypass
            }
        });
 
        for (const doc of docs) {
            // If already overridden AND no new/unprocessed CPT codes exist, skip execution
            if (isAlreadyOverridden(doc) && !hasUnprocessedCPTCodes(doc)) {
                clearInterval(intervalId);
                return;
            }
        }
 
        if (hasClicked && hasOverridden) return;
 
        docs.forEach(doc => {
            if (!hasClicked) attemptOverride(doc);
            if (!hasOverridden) processDocument(doc);
        });
    }
 
    const intervalId = setInterval(() => {
        runAllChecks();
    }, 500);
})();


/* Imported from the attached TamperMonkey script; adapted for DanMed. */
(function initAttachmentDocumentShortcuts() {
    'use strict';

    const DEFAULT_ATTACHMENT_SHORTCUTS = window.DANMED_DEFAULT_SHORTCUT_LISTS.attachmentDocumentShortcuts;
    let SHORTCUTS = window.DanMedGetShortcutList('attachmentDocumentShortcuts', DEFAULT_ATTACHMENT_SHORTCUTS);
    window.addEventListener('danmed-shortcuts-updated', () => {
        SHORTCUTS = window.DanMedGetShortcutList('attachmentDocumentShortcuts', DEFAULT_ATTACHMENT_SHORTCUTS);
        removeShortcutButtons();
        init();
    });

    function setInputValue(input, value) {
        const setter = Object.getOwnPropertyDescriptor(
            Object.getPrototypeOf(input),
            'value'
        )?.set || Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        if (setter) setter.call(input, value);
        else input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function selectCategory(category) {
        const categorySelect = document.querySelector('[data-identifier="file-attachment-category-select"]');
        const categoryInput = categorySelect?.querySelector('input');
        if (!categoryInput) return;

        categoryInput.focus();
        setInputValue(categoryInput, category);
        setTimeout(() => {
            if (!window.DanMedFeatureEnabled('attachmentDocumentShortcuts')) return;
            const option = Array.from(document.querySelectorAll(
                'ng-dropdown-panel .ng-option, .ui-select-choices-row, [role="option"]'
            )).find(el => (el.innerText || el.textContent || '').trim() === category);
            if (option) {
                option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
                option.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
                option.click();
            } else {
                categoryInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', keyCode: 40, bubbles: true }));
                categoryInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
            }
            setTimeout(() => categoryInput.blur(), 100);
        }, 800);
    }

    function applyShortcut(shortcut) {
        if (!window.DanMedFeatureEnabled('attachmentDocumentShortcuts')) return;
        const titleInput = document.querySelector('input#fileAttachmentTitle');
        if (!titleInput) return;
        setInputValue(titleInput, shortcut.title);
        selectCategory(shortcut.category);
    }

    function removeShortcutButtons() {
        document.querySelectorAll('.dm-attachment-list').forEach(el => el.remove());
    }

    function init() {
        if (!window.DanMedFeatureEnabled('attachmentDocumentShortcuts')) {
            removeShortcutButtons();
            return;
        }
        const titleInput = document.querySelector('input#fileAttachmentTitle');
        if (!titleInput) { removeShortcutButtons(); return; }
        let container = document.querySelector('.dm-attachment-list');
        if (!container) {
            container=document.createElement('div');
            container.className='dm-attachment-list';
            container.append(window.DanMedCreateShortcutHeader('Attachments','attachmentDocumentShortcuts','attachment'));
        }
        if(container.parentElement!==titleInput.parentElement)titleInput.after(container);
        SHORTCUTS.forEach(shortcut => {
            if (document.getElementById(shortcut.id)) return;
            const button = document.createElement('button');
            button.id = shortcut.id || `danmed-attachment-${shortcut.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
            button.textContent = shortcut.label;
            button.type = 'button';
            button.className = 'btn btn-info btn-xs danmed-attachment-shortcut';
            button.style.marginTop = '4px';
            button.style.display = 'inline-flex';
            button.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                applyShortcut(shortcut);
            });
            container.appendChild(button);
        });

        filterAttachmentShortcuts();
    }
    const categoryField='[data-identifier="file-attachment-category-select"] input';
    function filterAttachmentShortcuts(event){
        const title=document.querySelector('input#fileAttachmentTitle');
        if(!title)return;
        const category=document.querySelector(categoryField);
        const active=event?.target||document.activeElement;
        const query=(active===category?category.value:active===title?title.value:title.value||category?.value||'').trim().toLowerCase();
        const words=query.split(/\s+/);
        let count=0;
        for(const button of document.querySelectorAll('.danmed-attachment-shortcut')){
            const shortcut=SHORTCUTS.find(item=>button.id===(item.id||`danmed-attachment-${item.label.toLowerCase().replace(/[^a-z0-9]+/g,'-')}`));
            const searchable=[shortcut?.label,shortcut?.title,shortcut?.category].join(' ').toLowerCase();
            button.style.display=words.every(word=>searchable.includes(word))?'inline-flex':'none';
            if(button.style.display!=='none')count++;
        }
        const group=document.querySelector('.dm-attachment-list');
        if(group)window.DanMedHeadingCount(group,count);
    }
    for(const type of ['input','change','focusin']){
        document.addEventListener(type,event=>{
            if(event.target.matches?.('input#fileAttachmentTitle,'+categoryField))filterAttachmentShortcuts(event);
        },true);
    }

    const observer = new MutationObserver(init);
    if (document.body) observer.observe(document.body, { childList: true, subtree: true });
    init();
})();
