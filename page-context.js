(() => {
  'use strict';

  function setNativeValue(select, value) {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    if (!setter) throw new Error('Native HTMLSelectElement.value setter is unavailable');
    setter.call(select, value);
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function findPageSize() {
    return document.querySelector('#pageSizeSelect') ||
      document.querySelector('select[ng-model="params.count"]');
  }

  function findPageSizeButton() {
    return [...document.querySelectorAll('#resultsContainer button, button[ng-click*="params.count"], button[ng-click*="count"]')]
      .find(button => button.textContent.trim() === '100');
  }

  function setPageSize100() {
    const select = findPageSize();
    const button = findPageSizeButton();
    if (!select && !button) throw new Error('View Records By control was not found');

    // The current report renders the count choices as Angular buttons. Keep
    // the native-select path for alternate report builds.
    if (button) button.click();
    if (select) {
      const option = [...select.options].find(o => o.text.trim() === '100' || o.value === 'number:100');
      if (option) setNativeValue(select, option.value);
    }

    // Then update the AngularJS getter/setter model in the page's own JS context.
    const angular = window.angular;
    if (angular) {
      const apply = () => {
        try {
          const target = button || select;
          const element = target ? angular.element(target) : null;
          let scope = element?.scope?.() || element?.isolateScope?.();
          if (!scope && target) {
            let parent = target.parentElement;
            while (parent && !scope) {
              scope = angular.element(parent).scope?.() || angular.element(parent).isolateScope?.();
              parent = parent.parentElement;
            }
          }
          if (typeof scope?.params?.count === 'function') {
            scope.params.count(100);
          } else if (scope?.$eval) {
            scope.$eval('params.count(100)');
          } else if (window.erCtrl?.params?.count) {
            window.erCtrl.params.count(100);
          }
        } catch (error) {
          console.warn('[Eligibility Helper] Angular page-size update failed', error);
        }
      };
      if (scope?.$applyAsync) scope.$applyAsync(apply); else apply();
    }

    window.postMessage({
      source: 'modmed-eligibility-helper-page',
      type: 'page-size-result',
      value: select?.value || '',
      label: button?.textContent?.trim() || select?.options[select.selectedIndex]?.text?.trim() || ''
    }, '*');
  }

  function announceReady() {
    window.postMessage({ source: 'modmed-eligibility-helper-page', type: 'bridge-ready' }, '*');
  }

  window.addEventListener('message', event => {
    if (event.source !== window || !event.data || event.data.source !== 'modmed-eligibility-helper-content') return;
    if (event.data.type !== 'set-page-size-100') return;
    let attempts = 0;
    const retry = () => {
      try { setPageSize100(); }
      catch (error) {
        if (++attempts < 40) return setTimeout(retry, 250);
        window.postMessage({ source: 'modmed-eligibility-helper-page', type: 'page-size-error', message: error.message }, '*');
      }
    };
    retry();
  });

  announceReady();
})();
