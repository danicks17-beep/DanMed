(() => {
  'use strict';
  if (window.top !== window) return;

  const PAGE = 'modmed-eligibility-helper-page';
  const state = { enabled: false, running: false, cancelRequested: false, initialized: false, bridgeInjected: false, bridgeReady: false, sizeTimer: null, reportRoute: '' };

  function isEligibilityReportRoute() {
    return location.hash.includes('eligibilityReport');
  }
  function setEnabled(enabled) {
    state.enabled = enabled;
    if (!enabled) {
      state.cancelRequested = true;
      if (state.sizeTimer) clearInterval(state.sizeTimer);
      state.sizeTimer = null;
      state.initialized = false;
      return;
    }
    init();
  }
  function injectPageBridge() {
    if (!state.enabled || !isEligibilityReportRoute() || state.bridgeInjected) return;
    state.bridgeInjected = true;
    const bridge = document.createElement('script');
    bridge.src = chrome.runtime.getURL('page-context.js');
    bridge.onload = () => {
      state.bridgeReady = true;
      bridge.remove();
      requestPageSize100();
    };
    (document.head || document.documentElement).appendChild(bridge);
  }
  window.addEventListener('message', event => {
    if (event.source === window && event.data?.source === PAGE && event.data.type === 'bridge-ready') {
      state.bridgeReady = true;
      if (state.enabled) requestPageSize100();
    }
  });
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes.extensionSettings) return;
    const settings = changes.extensionSettings.newValue || {};
    setEnabled(settings.masterEnable !== false && settings.eligibilityHelper !== false);
  });
  chrome.storage.local.get(['extensionSettings'], result => {
    const settings = result.extensionSettings || {};
    setEnabled(settings.masterEnable !== false && settings.eligibilityHelper !== false);
  });
  function assertEnabled() {
    if (!state.enabled || state.cancelRequested) throw new Error('Eligibility helper is disabled.');
  }

  function reportRoot() { return document.querySelector('#resultsContainer'); }
  function pageSizeSelect() { return document.querySelector('#pageSizeSelect, select[ng-model="params.count"]'); }
  function pageSizeButton() {
    return [...document.querySelectorAll('#resultsContainer button, button[ng-click*="params.count"], button[ng-click*="count"]')]
      .find(button => button.textContent.trim() === '100');
  }
  function pageSizeIs100() {
    const select = pageSizeSelect();
    const button = pageSizeButton();
    return !!((select && (select.value === 'number:100' || select.options[select.selectedIndex]?.text.trim() === '100')) ||
      (button && button.classList.contains('active')));
  }
  function rows() { return [...document.querySelectorAll('#reportTable > tbody > tr[ng-repeat*="entry in erCtrl.reportEntries"], #reportTable > tbody > tr.ng-scope')]; }
  function rowKey(row) {
    const policy = row.querySelector('[data-title-text="Policy Number"] a, td[data-title*="Policy Number"] a');
    const patient = row.querySelector('[ng-bind*="patientName"], .patient-name, td[data-title-text="Patient"] a');
    const appointment = row.querySelector('[data-title-text="Appointment"] a, td[data-title*="Appointment"] a');
    const key = [policy?.textContent.trim(), patient?.textContent.trim(), appointment?.textContent.trim()].filter(Boolean).join('|');
    if (key) return key;
    return [...row.querySelectorAll('td[data-title-text]')]
      .filter(td => !/status/i.test(td.getAttribute('data-title-text') || ''))
      .slice(0, 4)
      .map(td => td.textContent.trim().replace(/\s+/g, ' ')).join('|');
  }
  function signature(row) {
    const select = row.querySelector('select[name="reviewStatus"]');
    const date = row.querySelector('[data-identifier="reviewedDate"]');
    const info = row.querySelector('[uib-tooltip], [tooltip-placement]');
    const status = row.querySelector('[data-title-text="Status"], td[data-title*="Status"]');
    return [select?.value || select?.selectedOptions?.[0]?.textContent.trim() || '', date?.textContent.trim() || '', info?.getAttribute('uib-tooltip') || '', status?.textContent.trim() || ''].join('|');
  }
  function requestSentTime(row) {
    const node = row.querySelector('span[ng-bind*="entry.latestHistory.requestSentTime"], [ng-bind*="latestHistory.requestSentTime"]');
    return node?.textContent.trim() || '';
  }
  function isUnknownWithoutTimestamp(row) {
    const status = row.querySelector('[data-title-text="Status"], td[data-title*="Status"]');
    return /\bunknown\b/i.test(status?.textContent || '') && !requestSentTime(row);
  }
  function pageFingerprint() { return rows().map(row => `${rowKey(row)}=${signature(row)}`).join('\n'); }
  function reportPager() {
    return document.querySelector('#reportTable + div[ng-table-pagination], #reportTable ~ div[ng-table-pagination]');
  }
  function isDisabled(el) {
    return !el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('li')?.classList.contains('disabled');
  }
  function clickNative(el) {
    if (!el || isDisabled(el)) return false;
    el.click();
    return true;
  }
  function waitFor(predicate, timeout = 30000, interval = 150) {
    const start = Date.now();
    return new Promise((resolve, reject) => {
      const tick = () => {
        let ok = false;
        if (!state.enabled || state.cancelRequested) return reject(new Error('Eligibility helper is disabled.'));
        try { ok = !!predicate(); } catch (_) {}
        if (ok) return resolve(ok);
        if (Date.now() - start >= timeout) return reject(new Error('Timed out waiting for the report to update.'));
        setTimeout(tick, interval);
      };
      tick();
    });
  }
  async function waitForStableTable(previousFingerprint = '') {
    let last = '';
    let stablePolls = 0;
    await waitFor(() => {
      const current = pageFingerprint();
      if (!current || (previousFingerprint && current === previousFingerprint)) {
        last = '';
        stablePolls = 0;
        return false;
      }
      if (current === last) stablePolls++;
      else {
        last = current;
        stablePolls = 0;
      }
      return stablePolls >= 3;
    }, 30000, 250);
  }
  function requestPageSize100() {
    if (!state.enabled || !state.bridgeReady) return;
    window.postMessage({ source: 'modmed-eligibility-helper-content', type: 'set-page-size-100' }, '*');
  }
  function setNativePageSize100(select) {
    const option = [...select.options].find(o => o.text.trim() === '100' || o.value === 'number:100');
    if (!option) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    if (!setter) return false;
    setter.call(select, option.value);
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  function clickPageSizeButton100(button) {
    if (!button) return false;
    button.click();
    return true;
  }
  function keepPageSizeAt100() {
    if (!state.enabled) return;
    if (state.sizeTimer) {
      return;
    }
    const apply = () => {
      if (!state.enabled) return;
      const select = pageSizeSelect();
      const button = pageSizeButton();
      const already100 = pageSizeIs100();
      if (!already100 && button) clickPageSizeButton100(button);
      if (!already100 && select) setNativePageSize100(select);
      if (!already100) requestPageSize100();
    };
    apply();
    // Angular may replace the select or restore its model during a later digest.
    // Keep enforcing the requested value while this report route is open.
    state.sizeTimer = setInterval(() => {
      if (!state.enabled || !isEligibilityReportRoute()) {
        clearInterval(state.sizeTimer);
        state.sizeTimer = null;
        return;
      }
      apply();
    }, 500);
  }
  function init() {
    if (!state.enabled || !isEligibilityReportRoute()) return;
    const route = location.hash;
    if (state.reportRoute !== route) {
      state.reportRoute = route;
      state.bridgeInjected = false;
      state.bridgeReady = false;
      if (state.sizeTimer) {
        clearInterval(state.sizeTimer);
        state.sizeTimer = null;
      }
    }
    injectPageBridge();
    keepPageSizeAt100();
  }
  const observer = new MutationObserver(() => init());
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
