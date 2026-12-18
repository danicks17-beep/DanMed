// DanMed feature settings are shared by the popup and every content feature.
const DANMED_DEFAULT_SETTINGS = {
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
  attachmentDocumentShortcuts: true
};
let danmedSettings = { ...DANMED_DEFAULT_SETTINGS };
let danmedShortcutLists = {};
chrome.storage.local.get(['extensionSettings'], (result) => {
  danmedSettings = { ...DANMED_DEFAULT_SETTINGS, ...(result.extensionSettings || {}) };
  window.dispatchEvent(new Event('danmed-settings-updated'));
});
chrome.storage.local.get(['shortcutLists'], (result) => {
  danmedShortcutLists = result.shortcutLists || {};
  window.DanMedCleanShortcutLists(danmedShortcutLists);
  window.dispatchEvent(new CustomEvent('danmed-shortcuts-updated'));
});
window.DanMedGetShortcutList = (key, fallback) => {
  const canonicalKey = key === 'taskStaffShortcuts' ? 'staffShortcuts' : key;
  const saved = danmedShortcutLists[canonicalKey] || (key === 'taskStaffShortcuts' ? danmedShortcutLists.taskStaffShortcuts : undefined);
  return Array.isArray(saved) ? saved : fallback;
};
window.DanMedSortShortcuts = (items) => [...items].sort((a, b) => Number(b.pinned === true) - Number(a.pinned === true));
window.DanMedToggleShortcutPin = (listKey, item) => {
  const canonicalKey = listKey === 'taskStaffShortcuts' ? 'staffShortcuts' : listKey;
  chrome.storage.local.get(['shortcutLists'], (result) => {
    const lists = result.shortcutLists || {};
    const defaults = window.DANMED_DEFAULT_SHORTCUT_LISTS[canonicalKey] || [];
    const list = Array.isArray(lists[canonicalKey]) ? lists[canonicalKey] : (Array.isArray(lists.taskStaffShortcuts) && canonicalKey === 'staffShortcuts' ? lists.taskStaffShortcuts : JSON.parse(JSON.stringify(defaults)));
    const items = canonicalKey === 'payerShortcuts' ? list.flatMap(group => group.items || []) : list;
    const target = items.find(candidate => candidate.label === item.label && candidate.search === item.search);
    if (!target) return;
    target.pinned = target.pinned !== true;
    chrome.storage.local.set({ shortcutLists: { ...lists, [canonicalKey]: list } });
  });
};
window.DanMedCreatePinButton = (listKey, item) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'danmed-pin-shortcut';

  const update = () => {
    button.setAttribute('aria-pressed', String(item.pinned === true));
    button.title = item.pinned === true ? 'Unpin shortcut' : 'Pin shortcut';
    button.setAttribute('aria-label', button.title);
  };
  update();
  const stop = (event) => { event.preventDefault(); event.stopPropagation(); };
  button.addEventListener('mousedown', stop);
  button.addEventListener('click', (event) => {
    stop(event);
    item.pinned = item.pinned !== true;
    update();
    window.DanMedToggleShortcutPin(listKey, item);
  });
  return button;
};
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes.paletteLabels || changes.snoozedTasks) injectTaskCustomColumns();
  if (changes.extensionSettings) {
    danmedSettings = { ...DANMED_DEFAULT_SETTINGS, ...(changes.extensionSettings.newValue || {}) };
    if (!DanMedFeatureEnabled('featureHover')) removeTaskTooltip();
    if (!DanMedFeatureEnabled('featureTaskTools')) {
      removeTaskTooltip();
      document.querySelectorAll('.modmed-custom-th, .modmed-custom-cell, .modmed-snooze-wrapper-original, #snoozed-tab-btn').forEach(el => el.remove());
      document.querySelectorAll('tr.danmed-snoozed-hidden').forEach(el => el.classList.remove('danmed-snoozed-hidden'));
    }
    cleanupDanMedFeatureDom();
    window.dispatchEvent(new Event('danmed-settings-updated'));
  }
  if (changes.shortcutLists) {
    danmedShortcutLists = changes.shortcutLists.newValue || {};
    window.DanMedCleanShortcutLists(danmedShortcutLists);
    window.dispatchEvent(new CustomEvent('danmed-shortcuts-updated'));
  }
});
function DanMedFeatureEnabled(feature) {
  const canonicalFeature = feature === 'taskStaffShortcuts' ? 'staffShortcuts' : feature;
  return danmedSettings.masterEnable !== false && danmedSettings[canonicalFeature] !== false;
}
window.DanMedFeatureEnabled = DanMedFeatureEnabled;

const danmedOriginalDocumentTitle = document.title;
let danmedLastRouteTitle = '';

function getDanMedStaffRoute() {
  const hash = window.location.hash || '';
  const route = hash.split('?')[0].replace(/^#\/?/, '/');
  return route.replace(/^\/practice\/staff\/?/, '/').replace(/\/$/, '') || '/';
}

function getVisiblePatientName() {
  const candidates = Array.from(document.querySelectorAll('a, h1, h2, h3, h4, [role="heading"]'))
    .map(el => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim())
    .filter(text => text && text.length <= 100 && text.split(',').length === 2);
  return candidates.find(text => {
    const parts = text.split(',').map(part => part.trim());
    return parts[0] && parts[1] && !/^(home|schedule|patients|tasks|orders|notes|manage)$/i.test(parts[0]);
  }) || '';
}

function getCheckInPatientName() {
  const patientName = getVisiblePatientName();
  // The Check In header includes a middle initial for some patients; keep the
  // requested concise format for that route while preserving full names on Check Out.
  return patientName.replace(/,\s+([^,]+)\s+[A-Z]\.$/, ', $1');
}

function updateDanMedDocumentTitle() {
  const route = getDanMedStaffRoute();
  let title = '';
  if (route === '/master-checkin/home/masterCheckinView') {
    title = 'Appt Flow';
  } else if (route.startsWith('/master-checkin/checkIn/')) {
    const patientName = getCheckInPatientName();
    title = patientName ? `Check In: ${patientName}` : 'Check In';
  } else if (route.startsWith('/master-checkin/checkOut/')) {
    const patientName = getVisiblePatientName();
    title = patientName ? `Check Out: ${patientName}` : 'Check Out';
  } else if (route.startsWith('/patient/') && route.includes('/edit-patient/financials/')) {
    const patientName = getVisiblePatientName();
    title = patientName ? `Financials: ${patientName}` : 'Financials';
  } else if (route.startsWith('/patient/') && route.includes('/edit-patient/contact-info')) {
    const patientName = getVisiblePatientName();
    title = patientName ? `Demos: ${patientName}` : 'Contact Info';
  } else if (route.startsWith('/patient/') && route.includes('/chart/tasks')) {
    const patientName = getVisiblePatientName();
    title = patientName ? `Tasks: ${patientName}` : 'Tasks';
  } else if (route.startsWith('/patient/') && route.includes('/edit-patient/patient-insurance/')) {
    const patientName = getVisiblePatientName();
    title = patientName ? `Insurance: ${patientName}` : 'Insurance';
  } else if (route.startsWith('/patient/') && route.includes('/chart/')) {
    const patientName = getVisiblePatientName();
    title = patientName || 'Patient Chart';
  } else if (route.startsWith('/tasks/task-details/')) {
    const patientName = getVisiblePatientName();
    title = patientName ? `Task: ${patientName}` : 'Task Details';
  } else if (route.startsWith('/tasks/manage/')) {
    title = 'Tasks';
  } else if (route === '/scheduler') {
    title = 'Schedule';
  } else {
    title = danmedOriginalDocumentTitle;
  }
  if (title && document.title !== title) document.title = title;
  danmedLastRouteTitle = `${route}|${title}`;
}

function setNativeSelectValue(select, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  if (setter) setter.call(select, value);
  else select.value = value;
  ['input', 'change'].forEach(type => select.dispatchEvent(new Event(type, { bubbles: true })));
}

let danmedRecordsPerPageInitializedRoute = '';

function setRecordsPerPage100() {
  const route = getDanMedStaffRoute();
  const isTasksManagement = route.startsWith('/tasks/manage/');
  const isFaxesManagement = route.startsWith('/faxes/manage/');
  if (!isTasksManagement && !isFaxesManagement) return;
  if (danmedRecordsPerPageInitializedRoute === route) return;

  const selects = Array.from(document.querySelectorAll('select')).filter(select => {
    const options = Array.from(select.options || []).map(option => option.text.trim());
    const context = (select.closest('label, .form-group, td, div')?.innerText || '').replace(/\s+/g, ' ');
    return options.includes('100') && /View Records By/i.test(context) &&
      (isTasksManagement ? options.includes('10') : options.includes('25'));
  });
  selects.forEach(select => {
    if (select.value !== '100' && select.value !== 100) setNativeSelectValue(select, '100');
  });
  if (selects.length) {
    danmedRecordsPerPageInitializedRoute = route;
  }

  // Fallback for an ng-select implementation if the application replaces the native control.
  const recordLabel = Array.from(document.querySelectorAll('label, span, div')).find(el =>
    /View Records By/i.test((el.innerText || '').replace(/\s+/g, ' ')) && el.querySelector('ng-select')
  );
  const ngSelect = recordLabel?.querySelector('ng-select');
  if (ngSelect && !/\b100\b/.test(ngSelect.innerText || '')) {
    ngSelect.querySelector('.ng-select-container')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    ngSelect.querySelector('.ng-select-container')?.click();
    setTimeout(() => {
      const option = Array.from(document.querySelectorAll('ng-dropdown-panel .ng-option'))
        .find(el => (el.innerText || '').trim() === '100');
      option?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      option?.click();
    }, 50);
    danmedRecordsPerPageInitializedRoute = route;
  }
}

function applyDanMedRouteEnhancements() {
  updateDanMedDocumentTitle();
  setRecordsPerPage100();
}

function cleanupDanMedFeatureDom() {
  document.querySelectorAll('[data-danmed-list], #payer-shortcuts-container, .dm-attachment-list, .modmed-task-tooltip').forEach(el => el.remove());
  document.querySelectorAll('.col-md-8.appt-row-center').forEach(el => {
    el.classList.remove('danmed-new-patient','danmed-special-visit');
    if (el.style.backgroundColor === 'rgb(230, 231, 255)' || el.style.backgroundColor === 'rgb(252, 241, 210)') el.style.removeProperty('background-color');
  });
}
// Check if current route is strictly in Tasks Management grid
function isTasksPage() {
  return window.location.hash.includes('/tasks/manage/');
}

// Find the task ID anywhere in the row and return the specific cell containing it
function getTaskCellAndId(row) {
  // Never treat a user-entered label or color name as a task identifier.
  const cells = [...row.cells].filter(cell => cell.tagName === 'TD' && !cell.classList.contains('modmed-custom-cell'));
  const headers = [...(row.closest('table')?.tHead?.rows[0]?.cells || [])]
    .filter(cell => !cell.classList.contains('modmed-custom-th'));
  const taskIndex = headers.findIndex(cell => /^task(?:\s*(?:id|#|number|no\.?))?$/i.test(cell.textContent.trim()));
  if (cells[taskIndex]) cells.unshift(...cells.splice(taskIndex, 1));
  for (const cell of cells) {
    const match = cell.innerText.match(/([A-Z]{2,6}-\d+|\d{7,})/);
    if (match) {
      return { cell, taskId: match[1] };
    }
  }
  return { cell: null, taskId: null };
}

function getTaskIdFromRow(row) {
  const result = getTaskCellAndId(row);
  return result.taskId;
}

// Position custom column header right after the "Priority" column
function getTaskToolsCell(row) {
  const header = row.closest('table')?.tHead?.rows[0];
  let index = -1;
  if (header) {
    let heading = header.querySelector(':scope > .modmed-custom-th');
    if (!heading) {
      heading = document.createElement('th');
      heading.className = 'modmed-custom-th';
      heading.scope = 'col';
      heading.textContent = 'Task tools';
    }
    const nativeHeaders = [...header.cells].filter(cell => cell !== heading);
    const priority = nativeHeaders.findIndex(cell => /priority/i.test(cell.textContent));
    index = priority < 0 ? nativeHeaders.length : priority + 1;
    if (heading.cellIndex !== index) header.insertBefore(heading, nativeHeaders[index] || null);
  }
  let cell = row.querySelector(':scope > .modmed-custom-cell');
  if (!cell) {
    cell = document.createElement('td');
    cell.className = 'modmed-custom-cell';
  }
  const nativeCells = [...row.cells].filter(td => td !== cell);
  const target = index < 0 ? nativeCells.length : Math.min(index, nativeCells.length);
  if (cell.cellIndex !== target) row.insertBefore(cell, nativeCells[target] || null);
  return cell;
}

// Helper to apply background color safely across the row
function applyRowColor(row, color) {
  if (color) {
    row.style.setProperty('background-color', color, 'important');
    row.querySelectorAll('td').forEach(td => {
      td.style.setProperty('background-color', color, 'important');
    });
  } else {
    row.style.removeProperty('background-color');
    row.querySelectorAll('td').forEach(td => {
      td.style.removeProperty('background-color');
    });
  }
}

// Listen for live toggle updates from the popup menu instantly
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'SETTINGS_UPDATED') {
    danmedSettings = { ...DANMED_DEFAULT_SETTINGS, ...(message.settings || {}) };
    if (!DanMedFeatureEnabled('featureHover')) removeTaskTooltip();
    if (!DanMedFeatureEnabled('featureTaskTools')) {
      removeTaskTooltip();
      document.querySelectorAll('.modmed-custom-th, .modmed-custom-cell, .modmed-snooze-wrapper-original, #snoozed-tab-btn').forEach(el => el.remove());
    }
    cleanupDanMedFeatureDom();
    window.dispatchEvent(new Event('danmed-settings-updated'));
  }
});

// --- PRECISE DOM SCRAPER FOR MODMED TASK DETAILS ---
function captureTaskNotesFromDetails() {
  if (!DanMedFeatureEnabled('featureTaskTools')) return;
  const hash = window.location.hash || '';
  const urlMatch = hash.match(/(?:task-details\/|communication\/|task\/)(\d+|[A-Z]{2,6}-\d+)/i);
  let taskId = urlMatch ? urlMatch[1] : sessionStorage.getItem('modmed_last_clicked_task');

  if (!taskId) return;

  const allElements = Array.from(document.querySelectorAll('div, span, p'));
  let latestNoteFormatted = '';

  for (const el of allElements) {
    const text = el.innerText || '';
    
    if (text.includes('Task Note') && text.includes('|')) {
      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      const headerLine = lines.find(l => l.includes('Task Note'));

      if (headerLine) {
        const cleanHeader = headerLine
          .replace('Task Note', '')
          .replace(/\|/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        const headerIndex = lines.indexOf(headerLine);
        const bodyLines = [];
        
        for (let i = headerIndex + 1; i < lines.length; i++) {
          let line = lines[i];
          if (line.includes('Task Note') || line.includes('Task History')) {
            break;
          }
          line = line.replace(/EditArchive/gi, '').trim();
          if (line) {
            bodyLines.push(line);
          }
        }

        if (bodyLines.length > 0) {
          const bodyText = bodyLines.join(' ');
          latestNoteFormatted = `${cleanHeader} : ${bodyText}`;
          break;
        }
      }
    }
  }

  if (latestNoteFormatted && latestNoteFormatted.length > 3) {
    saveCachedTaskNotes(taskId, latestNoteFormatted);
    
    const gridTaskId = sessionStorage.getItem('modmed_last_grid_task_id');
    if (gridTaskId && gridTaskId !== taskId) {
      saveCachedTaskNotes(gridTaskId, latestNoteFormatted);
    }
  }
}

function saveCachedTaskNotes(taskId, notes) {
  chrome.storage.local.get(['snoozedTasks'], (result) => {
    const snoozedTasks = result.snoozedTasks || {};
    if (!snoozedTasks[taskId]) {
      snoozedTasks[taskId] = {};
    }
    
    const timestamp = new Date().toLocaleString([], { 
      month: '2-digit', 
      day: '2-digit', 
      year: 'numeric', 
      hour: 'numeric', 
      minute: '2-digit' 
    });

    if (snoozedTasks[taskId].cachedNotes !== notes || !snoozedTasks[taskId].lastChecked) {
      snoozedTasks[taskId].cachedNotes = notes;
      snoozedTasks[taskId].lastChecked = timestamp;
      chrome.storage.local.set({ snoozedTasks });
    }
  });
}

// Global Event Delegation for Row Hover Previews
document.addEventListener('mouseover', (e) => {
  if (!isTasksPage()) {
    removeTaskTooltip();
    return;
  }
  
  chrome.storage.local.get(['extensionSettings'], (result) => {
    const settings = result.extensionSettings || { masterEnable: true, featureHover: true };
    if (!settings.masterEnable || !settings.featureHover) return;

    const row = e.target.closest('table tbody tr');
    if (!row) return;

    if (window.currentHoveredRow === row) return;
    window.currentHoveredRow = row;

    const { taskId } = getTaskCellAndId(row);
    if (!taskId) return;

    chrome.storage.local.get(['snoozedTasks'], (res) => {
      const snoozedTasks = res.snoozedTasks || {};
      const snoozeData = snoozedTasks[taskId] || {};
      showTaskTooltip(row, taskId, snoozeData);
    });
  });
});

document.addEventListener('mouseout', (e) => {
  const row = e.target.closest('table tbody tr');
  if (row && e.relatedTarget && !row.contains(e.relatedTarget)) {
    window.currentHoveredRow = null;
    removeTaskTooltip();
  }
});

window.addEventListener('hashchange', () => {
  if (!isTasksPage()) taskFilters.reset();
  danmedRecordsPerPageInitializedRoute = '';
  applyDanMedRouteEnhancements();
  window.currentHoveredRow = null;
  removeTaskTooltip();
  
  if (isTasksPage()) {
    setTimeout(() => {
      const activeTab = sessionStorage.getItem('modmed_active_task_tab');
      if (activeTab === 'snoozed') {
        const snoozedBtn = document.getElementById('snoozed-tab-btn');
        if (snoozedBtn && !snoozedBtn.classList.contains('active')) {
          snoozedBtn.click();
        }
      }
    }, 100);
  }
});

document.addEventListener('click', () => {
  if (!isTasksPage()) {
    window.currentHoveredRow = null;
    removeTaskTooltip();
  }
});

// Track task row clicks
document.addEventListener('click', (e) => {
  const row = e.target.closest('table tbody tr');
  if (row) {
    const taskId = getTaskIdFromRow(row);
    if (taskId) {
      sessionStorage.setItem('modmed_last_clicked_task', taskId);
      sessionStorage.setItem('modmed_last_grid_task_id', taskId);
    }
  }
});

// Inject Snooze button and Color picker
let gridRevision=0;
function injectTaskCustomColumns() {
  if (!DanMedFeatureEnabled('featureTaskTools') || !isTasksPage()) return;
  if (document.getElementById('active-snooze-popover') || document.querySelector('.modmed-color-palette-popup')) return;



  const revision=++gridRevision;
  chrome.storage.local.get(['snoozedTasks','paletteLabels'], (result) => {
    if(revision!==gridRevision || !isTasksPage() || !DanMedFeatureEnabled('featureTaskTools'))return;
    if (document.getElementById('active-snooze-popover') || document.querySelector('.modmed-color-palette-popup')) return;

    const snoozedTasks = result.snoozedTasks || {};
    const rows = document.querySelectorAll('table tbody tr');

    rows.forEach((row) => {
      const taskId = getTaskIdFromRow(row);
      if (!taskId) {
        row.classList.remove('danmed-snoozed-hidden');
        row.querySelector(':scope > .modmed-custom-cell')?.remove();
        return;
      }
      const customCell = getTaskToolsCell(row);
      if (customCell.dmBoundRow !== row || customCell.dataset.taskId !== taskId) {
        customCell.dmBoundRow = row;
        customCell.replaceChildren();
        customCell.dataset.taskId = taskId;
      }

      const snoozeData = snoozedTasks[taskId] || {};
      const now = new Date().getTime();
      const isCurrentlySnoozed = !!snoozeData.snoozeUntil && new Date(snoozedTasks[taskId].snoozeUntil).getTime() > now;
      const activeColor = snoozeData.rowColor || '';

      applyRowColor(row, activeColor);

      // --- A. INJECT SNOOZE BUTTON ---
      const existingWrapper = customCell.querySelector('.modmed-snooze-wrapper-original');
      const currentLabelAttr = existingWrapper?.getAttribute('data-label') || '';
      const newLabelVal = snoozeData.label || '';
      const hasBadge = existingWrapper?.classList.contains('is-snoozed-mode');

      if (!existingWrapper || existingWrapper.dataset.until !== (snoozeData.snoozeUntil || '') || (hasBadge !== isCurrentlySnoozed) || (currentLabelAttr !== newLabelVal)) {
        if (existingWrapper) existingWrapper.remove();

        const wrapper = document.createElement('div');
        wrapper.className = 'modmed-snooze-wrapper-original';
        wrapper.setAttribute('data-label', newLabelVal);
        wrapper.dataset.until = snoozeData.snoozeUntil || '';

        if (isCurrentlySnoozed) {
          wrapper.classList.add('is-snoozed-mode');
          const badge = document.createElement('span');
          badge.className = 'modmed-snoozed-badge';
          const dateStr = new Date(snoozeData.snoozeUntil).toLocaleDateString(undefined,{timeZone:'UTC'});
          badge.innerText = `Snoozed until ${dateStr}`;
          wrapper.appendChild(badge);

          const editBtn = document.createElement('button');
          editBtn.className = 'modmed-action-btn modmed-edit-btn';
          editBtn.innerText = 'Edit snooze';
          editBtn.type = 'button';
          editBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            showDatePickerPopover(editBtn, row, snoozeData);
          });
          wrapper.appendChild(editBtn);
        } else {
          const btn = document.createElement('button');
          btn.className = 'modmed-snooze-btn';
          btn.innerText = 'Snooze';
          btn.type = 'button';
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            showDatePickerPopover(btn, row, null, newLabelVal);
          });
          wrapper.appendChild(btn);
        }
        customCell.prepend(wrapper);
      }

      // --- B. INJECT LABEL & COLOR SWATCH PICKER ---
      const currentLabelTag = customCell.querySelector('.modmed-task-label-tag');
      const labelText = currentLabelTag?.textContent || '';
      const colorSwatchTrigger = customCell.querySelector('.modmed-color-trigger');
      const currentColorAttr = colorSwatchTrigger?.getAttribute('data-color') || '';

      const colorCaption = danMedColorName(activeColor, result.paletteLabels) || 'Color';
      if (!colorSwatchTrigger || colorSwatchTrigger.lastElementChild?.textContent !== colorCaption || labelText !== newLabelVal || currentColorAttr !== activeColor) {
        customCell.querySelector('.modmed-right-col-wrapper')?.remove();
        const rightWrapper = document.createElement('div');
        rightWrapper.className = 'modmed-right-col-wrapper';

        if (newLabelVal) {
          const labelTag = document.createElement('span');
          labelTag.className = 'modmed-task-label-tag';
          labelTag.textContent = newLabelVal;
          const clear = document.createElement('button');
          clear.type = 'button';
          clear.className = 'danmed-remove-label';
          clear.title = 'Remove label';
          clear.setAttribute('aria-label', 'Remove label: ' + newLabelVal);
          clear.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            if (getTaskIdFromRow(row) !== taskId) return;
            removeTaskLabel(taskId, clear);
          });
          labelTag.appendChild(clear);
          rightWrapper.appendChild(labelTag);
        }

        const colorBtn = document.createElement('button');
        colorBtn.className = 'modmed-color-trigger';
        colorBtn.type = 'button';
        colorBtn.title = colorCaption === 'Color' ? 'Change row color' : 'Change row color · ' + colorCaption;
        colorBtn.setAttribute('data-color', activeColor);
        
        const dot = document.createElement('span');
        dot.className = 'modmed-color-dot';
        if (activeColor) dot.style.backgroundColor = activeColor;
        colorBtn.appendChild(dot);

        const labelSpan = document.createElement('span');
        labelSpan.textContent = colorCaption;
        colorBtn.appendChild(labelSpan);

        colorBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          showColorPalettePopup(colorBtn, row, taskId);
        });

        rightWrapper.appendChild(colorBtn);
        customCell.appendChild(rightWrapper);
      }
    });
    taskFilters.update(snoozedTasks, result.paletteLabels);
  });
}

// --- HOVER TOOLTIP PREVIEW HELPERS ---
function showTaskTooltip(row, taskId, snoozeData) {
  removeTaskTooltip();
  if (!isTasksPage() || document.querySelector('.modmed-color-palette-popup, .snooze-picker-popover')) return;

  const notesText = snoozeData.cachedNotes ? snoozeData.cachedNotes : 'No notes viewed yet. Click into this task once to load its notes!';
  const lastCheckedTime = snoozeData.lastChecked ? snoozeData.lastChecked : 'Never';

  const tooltip = document.createElement('div');
  tooltip.className = 'modmed-task-tooltip';
  
  const titleEl = document.createElement('div');
  titleEl.className = 'modmed-tooltip-title';
  const heading = document.createElement('strong');
  heading.textContent = 'Last viewed task note';
  titleEl.append(heading, document.createTextNode(lastCheckedTime));
  tooltip.appendChild(titleEl);

  const contentEl = document.createElement('div');
  contentEl.className = 'modmed-tooltip-content';
  contentEl.innerText = notesText;
  tooltip.appendChild(contentEl);

  if (snoozeData.label) {
    const labelEl = document.createElement('div');
    labelEl.style.marginTop = '6px';
    labelEl.className = 'modmed-note-label';
    labelEl.innerText = `Label: ${snoozeData.label}`;
    tooltip.appendChild(labelEl);
  }

  document.body.appendChild(tooltip);

  const rect = row.getBoundingClientRect();
  tooltip.style.top = Math.max(8, Math.min(rect.top, innerHeight - tooltip.offsetHeight - 8)) + 'px';

  const removeOnMove = (e) => {
    if (!row.contains(e.target) && !tooltip.contains(e.target)) {
      removeTaskTooltip();
      document.removeEventListener('mousemove', removeOnMove);
    }
  };
  document.addEventListener('mousemove', removeOnMove);
}

function removeTaskTooltip() {
  document.querySelectorAll('.modmed-task-tooltip').forEach(el => el.remove());
}

// Keep DanMed panels inside the viewport, including when the palette expands.
function placeDanMedPanel(panel, trigger) {
  const rect = trigger.getBoundingClientRect();
  const height = panel.offsetHeight;
  const below = rect.bottom + 6;
  const top = below + height <= innerHeight - 8 ? below : rect.top - height - 6;
  panel.style.top = Math.max(8, top) + 'px';
  panel.style.left = Math.max(8, Math.min(rect.left, document.documentElement.clientWidth - panel.offsetWidth - 8)) + 'px';
}

function openDanMedPanel(panel, trigger, heading) {
  removeTaskTooltip();
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', heading);
  const bar = document.createElement('div');
  bar.className = 'danmed-panel-title';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'danmed-dismiss';
  close.setAttribute('aria-label', 'Close');
  bar.append(heading, close);
  panel.prepend(bar);
  document.body.appendChild(panel);
  placeDanMedPanel(panel, trigger);
  const listeners = new AbortController();
  const options = { signal: listeners.signal, capture: true };
  const dismiss = () => { panel.remove(); trigger.focus({preventScroll:true}); };
  close.onclick = dismiss;
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.stopPropagation(); dismiss(); }
  }, options);
  document.addEventListener('pointerdown', event => {
    if (!panel.contains(event.target) && !trigger.contains(event.target)) panel.remove();
  }, options);
  const position = () => {
    if (trigger.isConnected) placeDanMedPanel(panel, trigger);
    else panel.remove();
  };
  window.addEventListener('resize', position, options);
  window.addEventListener('scroll', position, options);
  const watcher = new MutationObserver(() => {
    if (!panel.isConnected) { listeners.abort(); watcher.disconnect(); }
  });
  watcher.observe(document.body, {childList:true});
  panel.querySelector('input[type=date], .modmed-palette-swatch[aria-pressed=true]')?.focus({preventScroll:true});
}

// Inline Popover to pick a Snooze Date and Label
function showDatePickerPopover(buttonEl, row, existingData = null, currentLabel = '') {
  document.querySelectorAll('.modmed-color-palette-popup, .snooze-picker-popover').forEach(el => el.remove());

  const popover = document.createElement('div');
  popover.id = 'active-snooze-popover';
  popover.className = 'snooze-picker-popover';

  function field(caption, input) {
    const label = document.createElement('label');
    label.append(caption, input);
    popover.appendChild(label);
  }
  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  if (existingData && existingData.snoozeUntil) {
    dateInput.value = existingData.snoozeUntil.split('T')[0];
  } else {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    dateInput.value = tomorrow.toISOString().split('T')[0];
  }
  field('Snooze until', dateInput);

  const labelInput = document.createElement('input');
  labelInput.type = 'text';
  labelInput.value = existingData?.label || currentLabel;
  field('Label (optional)', labelInput);

  const btnContainer = document.createElement('div');
  btnContainer.style.display = 'flex';
  btnContainer.style.gap = '4px';

  const confirmBtn = document.createElement('button');
  confirmBtn.className = 'modmed-popover-save';
  confirmBtn.innerText = existingData ? 'Save changes' : 'Snooze';
  confirmBtn.addEventListener('click', () => {
    const selectedDate = new Date(dateInput.value);
    const taskId = getTaskIdFromRow(row);
    if (taskId && !isNaN(selectedDate.getTime())) {
      saveTaskSnoozeAndLabel(taskId, selectedDate, labelInput.value.trim());
    }
    popover.remove();
  });
  btnContainer.appendChild(confirmBtn);

  if (existingData && existingData.snoozeUntil) {
    const cancelSnoozeBtn = document.createElement('button');
    cancelSnoozeBtn.className = 'modmed-popover-cancel';
    cancelSnoozeBtn.innerText = 'Unsnooze';
    cancelSnoozeBtn.addEventListener('click', () => {
      const taskId = getTaskIdFromRow(row);
      if (taskId) {
        removeSnoozeTask(taskId, !labelInput.value.trim());
      }
      popover.remove();
    });
    btnContainer.appendChild(cancelSnoozeBtn);
  }

  popover.appendChild(btnContainer);

  openDanMedPanel(popover, buttonEl, existingData ? 'Edit snooze' : 'Snooze task');
}

// Clearing the label must never reschedule a task or reset its other metadata.
function removeTaskLabel(taskId, button) {
  button.disabled = true;
  removeTaskTooltip();
  function failed() {
    if (!chrome.runtime.lastError) return false;
    button.disabled = false;
    window.alert('Could not remove the task label. ' + chrome.runtime.lastError.message);
    return true;
  }
  chrome.storage.local.get(['snoozedTasks'], ({snoozedTasks = {}} = {}) => {
    if (failed()) return;
    if (!snoozedTasks[taskId]?.label) return injectTaskCustomColumns();
    delete snoozedTasks[taskId].label;
    chrome.storage.local.set({snoozedTasks}, () => {
      if (!failed()) injectTaskCustomColumns();
    });
  });
}

// Storage helpers
function saveTaskSnoozeAndLabel(taskId, snoozeUntilDate, label) {
  chrome.storage.local.get(['snoozedTasks'], (result) => {
    const snoozedTasks = result.snoozedTasks || {};
    snoozedTasks[taskId] = {
      ...snoozedTasks[taskId],
      snoozeUntil: snoozeUntilDate.toISOString(),
      snoozedAt: new Date().toISOString(),
      label: label || ''
    };
    chrome.storage.local.set({ snoozedTasks }, () => {
      applyTaskFiltering();
    });
  });
}

function updateTaskColor(taskId, color) {
  chrome.storage.local.get(['snoozedTasks'], (result) => {
    const snoozedTasks = result.snoozedTasks || {};
    if (!snoozedTasks[taskId]) {
      snoozedTasks[taskId] = {};
    }
    snoozedTasks[taskId].rowColor = color;
    chrome.storage.local.set({ snoozedTasks });
  });
}

function removeSnoozeTask(taskId, clearLabel = false) {
  chrome.storage.local.get(['snoozedTasks'], (result) => {
    const snoozedTasks = result.snoozedTasks || {};
    if (snoozedTasks[taskId]) {
      delete snoozedTasks[taskId].snoozeUntil;
      delete snoozedTasks[taskId].snoozedAt;
      if (clearLabel) delete snoozedTasks[taskId].label;
    }
    chrome.storage.local.set({ snoozedTasks }, () => {
      applyTaskFiltering();
    });
  });
}

// Inject Custom "Snoozed" Tab right after "All Tasks"
function injectSnoozedTab() {
  if (!DanMedFeatureEnabled('featureTaskTools') || !isTasksPage() || document.getElementById('snoozed-tab-btn')) return;

  const candidates = Array.from(document.querySelectorAll('a, button, div, span')).filter(el=>!el.children.length);
  const allTasksEl = candidates.find(el=>el.textContent.trim()==='All Tasks') ||
    candidates.find(el=>/^Received(?:\s*\(\d+\))?$/i.test(el.textContent.trim()) && el.closest('li,[role=tab]'));

  if (!allTasksEl) return;

  const tabItem = allTasksEl.closest('li') || allTasksEl.closest('[role=tab]') || allTasksEl.parentElement;
  const tabContainer = tabItem?.parentElement;

  if (!tabContainer) return;

  const snoozedTabItem = tabItem.cloneNode(true);
  snoozedTabItem.id = 'snoozed-tab-btn';

  snoozedTabItem.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  const childText = snoozedTabItem.querySelector('a, button, span, div') || snoozedTabItem;
  childText.innerText = 'Snoozed';
  childText.classList.add('danmed-snoozed-tab');
  
  snoozedTabItem.classList.remove('active', 'selected');
  childText.classList.remove('active', 'selected');

  snoozedTabItem.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();

    tabContainer.querySelectorAll('.active, .selected').forEach(el => {
      el.classList.remove('active', 'selected');
    });

    snoozedTabItem.classList.add('active');
    childText.classList.add('active');

    sessionStorage.setItem('modmed_active_task_tab', 'snoozed');
    applyTaskFiltering();
  });

  Array.from(tabContainer.children).forEach(sibling => {
    if (sibling !== snoozedTabItem) {
      sibling.addEventListener('click', () => {
        snoozedTabItem.classList.remove('active');
        childText.classList.remove('active');
        sessionStorage.setItem('modmed_active_task_tab', 'received');
        applyTaskFiltering();
        setTimeout(applyTaskFiltering, 150);
      });
    }
  });

  tabContainer.appendChild(snoozedTabItem);

  if (sessionStorage.getItem('modmed_active_task_tab') === 'snoozed') {
    snoozedTabItem.click();
  }
}

// Filters are local to the current task page. A new grid can replace all
// its rows on pagination, so keep the selections outside the table DOM.
const taskFilters = (() => {
  const empty = () => ({ color: "", label: "", date: "" });
  const views = { received: empty(), snoozed: empty() };
  let bar, view, grid, timer;
  function reset() {
    clearTimeout(timer);
    bar?.remove();
    bar = grid = null;
    views.received = empty();
    views.snoozed = empty();
    document
      .querySelectorAll("tr.danmed-snoozed-hidden")
      .forEach((row) => row.classList.remove("danmed-snoozed-hidden"));
  }
  function build() {
    const el = document.createElement("div");
    el.className = "danmed-task-filters";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "Task filters");
    el.innerHTML = `
      <span class="dm-filter-title"><svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M6 12h12M10 18h4"/></svg>Filters</span>
      <label><span class="dm-filter-swatch" aria-hidden="true"></span><select aria-label="Filter by row color" data-filter="color"></select></label>
      <label><select aria-label="Filter by task label" data-filter="label"></select></label>
      <label hidden><select aria-label="Filter by snooze date" data-filter="date"></select></label>
      <button type="button">Clear filters</button>
      <span role="status" class="dm-filter-count"></span>`;
    el.addEventListener("change", (event) => {
      const key = event.target.dataset.filter;
      if (!key) return;
      views[view][key] = event.target.value;
      applyTaskFiltering();
    });
    el.querySelector("button").onclick = () => {
      views[view] = empty();
      applyTaskFiltering();
      el.querySelector("select").focus();
    };
    return el;
  }
  function setOptions(key, options) {
    const select = bar.querySelector('[data-filter="' + key + '"]');
    const value = views[view][key];
    // Keep an active value visible even when the last matching row is edited.
    if (value && !options.some(([id]) => id === value)) {
      options.push([
        value,
        select.selectedOptions[0]?.value === value
          ? select.selectedOptions[0].text
          : value.slice(1),
      ]);
    }
    const signature = JSON.stringify(options);
    if (select.dmSignature !== signature) {
      select.replaceChildren(
        ...options.map(([id, name]) => new Option(name, id)),
      );
      select.dmSignature = signature;
    }
    select.value = value;
    select.classList.toggle("dm-filter-selected", !!value);
    select.title = select.selectedOptions[0]?.text || "";
  }
  function matches(choice, actual) {
    if (!choice) return true;
    if (choice === "none") return !actual;
    if (choice === "any") return !!actual;
    return choice === "=" + actual;
  }
  function update(tasks, paletteLabels) {
    const snoozed =
      document
        .getElementById("snoozed-tab-btn")
        ?.classList.contains("active") || false;
    view = snoozed ? "snoozed" : "received";
    const filters = views[view];
    const all = [...document.querySelectorAll("table tbody tr")].filter((row) =>
      row.querySelector(":scope > .modmed-custom-cell"),
    );
    const tables = [...new Set(all.map(row=>row.closest("table")))];
    const table = tables.find(el=>[...(el.tHead?.rows[0]?.cells||[])].some(cell=>/priority|task id/i.test(cell.textContent))) || tables[0];
    if (!table) {
      clearTimeout(timer);
      bar?.remove();
      return;
    }
    if (!bar) bar = build();
    if (grid !== table || bar.parentElement !== table.parentElement) {
      grid = table;
      table.before(bar);
    }
    const now = Date.now();
    let expired = false;
    const colors = new Set(),
      labels = new Map(),
      dates = new Set();
    let total = 0,
      visible = 0,
      nearest = Infinity;
    for (const row of all) {
      const id = row.querySelector(":scope > .modmed-custom-cell").dataset
        .taskId;
      const item = tasks[id] || {};
      const until = Date.parse(item.snoozeUntil);
      const asleep = until > now;
      if (asleep) nearest = Math.min(nearest, until);
      else if (!snoozed && until <= now) {
        // Preserve the existing Received cleanup and keep labels and colors.
        delete item.snoozeUntil;
        expired = true;
      }
      const eligible = asleep === snoozed;
      const color = String(item.rowColor || "")
        .trim()
        .toLowerCase();
      const label = String(item.label || "").trim();
      const normalized = label.toLowerCase();
      const date = asleep ? new Date(until).toISOString().slice(0, 10) : "";
      const primary = row.closest("table") === table;
      const show =
        eligible &&
        (!primary ||
          (matches(filters.color, color) &&
            matches(filters.label, normalized) &&
            matches(filters.date, date)));
      row.classList.toggle("danmed-snoozed-hidden", !show);
      if (!primary || !eligible) continue;
      total++;
      if (show) visible++;
      if (color) colors.add(color);
      if (label && !labels.has(normalized)) labels.set(normalized, label);
      if (date) dates.add(date);
    }
    if (expired) chrome.storage.local.set({snoozedTasks:tasks});
    clearTimeout(timer);
    if (Number.isFinite(nearest))
      timer = setTimeout(
        applyTaskFiltering,
        Math.min(2147483647, nearest - now + 50),
      );
    const byName = (a, b) => a[1].localeCompare(b[1]);
    const names = [...colors].map((hex) => [
      "=" + hex,
      danMedColorName(hex, paletteLabels) ||
        danMedSwatches[hex] ||
        hex.toUpperCase(),
    ]);
    const repeated = new Set(
      names
        .filter((entry, i) =>
          names.some((other, j) => i !== j && entry[1] === other[1]),
        )
        .map((entry) => entry[1]),
    );
    for (const entry of names)
      if (repeated.has(entry[1])) entry[1] += " · " + entry[0].slice(1);
    setOptions("color", [
      ["", "All colors"],
      ["any", "Has color"],
      ["none", "No color"],
      ...names.sort(byName),
    ]);
    setOptions("label", [
      ["", "All labels"],
      ["any", "Has label"],
      ["none", "No label"],
      ...[...labels].map(([key, text]) => ["=" + key, text]).sort(byName),
    ]);
    bar.querySelector("[data-filter=date]").parentElement.hidden = !snoozed;
    if (snoozed)
      setOptions("date", [
        ["", "All snooze dates"],
        ...[...dates]
          .sort()
          .map((date) => [
            "=" + date,
            new Date(date + "T12:00:00").toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
          ]),
      ]);
    const dot = bar.querySelector(".dm-filter-swatch");
    dot.style.backgroundColor = filters.color.startsWith("=")
      ? filters.color.slice(1)
      : "";
    dot.classList.toggle("dm-no-color", filters.color === "none");
    const active = Object.values(filters).some(Boolean);
    bar.querySelector("button").disabled = !active;
    const count = bar.querySelector(".dm-filter-count");
    const text =
      visible === 0 && active
        ? "No matches · " + total + " loaded"
        : visible + " of " + total + " loaded";
    if (count.textContent !== text) count.textContent = text;
    count.classList.toggle("dm-zero", visible === 0 && active);
  }
  return { reset, update };
})();
function applyTaskFiltering() {
  if (!isTasksPage() || !DanMedFeatureEnabled("featureTaskTools")) {
    taskFilters.reset();
    return;
  }
  injectTaskCustomColumns();
}

// Watch for SPA DOM Updates & Continually Scrape Notes
let observerTimeout = null;
const observer = new MutationObserver(() => {
  applyDanMedRouteEnhancements();
  if (!DanMedFeatureEnabled('featureTaskTools')) return;
  captureTaskNotesFromDetails();

  if (!isTasksPage()) {
    removeTaskTooltip();
    return;
  }
  
  if (document.querySelector('ng-select.ng-select-opened')) return;
  if (document.getElementById('active-snooze-popover') || document.querySelector('.modmed-color-palette-popup')) return;
  if (observerTimeout) return;
  
  observerTimeout = setTimeout(() => {
    observerTimeout = null;
    injectSnoozedTab();
    applyTaskFiltering();
  }, 300);
});

observer.observe(document.body, { childList: true, subtree: true, characterData:true });
function refreshDanMedGrid(){
  if (isTasksPage() && DanMedFeatureEnabled('featureTaskTools')) injectSnoozedTab();
  applyTaskFiltering();
}
window.addEventListener('danmed-settings-updated',refreshDanMedGrid);
window.addEventListener('hashchange',refreshDanMedGrid);
refreshDanMedGrid();
applyDanMedRouteEnhancements();
setInterval(applyDanMedRouteEnhancements, 750);
