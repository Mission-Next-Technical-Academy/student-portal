/* One stack for every pop-up that takes over the page (the Message Instructor
 * pane, the orientation tour card, and so on).
 *
 *   const layer = MntModal.open(dialogEl, { modal, onEscape, initialFocus, restoreFocus, base });
 *   layer.close();
 *
 * What a layer gets:
 * - Focus moves into it (initialFocus, else the first control, else the dialog itself).
 * - modal: true (the default) traps Tab inside the dialog and makes #app (header and page)
 *   inert, so the page behind cannot be clicked, tabbed to or read. modal: false keeps the
 *   page live, for a tour step that asks the student to click the real control.
 * - Escape goes to the TOP layer only. onEscape decides what it does (default: close).
 *   Escape is left alone while a header Menu is open (that handler closes the Menu first)
 *   and while a text field has focus in a non-modal layer.
 * - close() can be called twice. A layer whose node is removed some other way (a bare
 *   .remove(), or render() replacing the page) is released by a MutationObserver, so
 *   #app can never stay inert by accident.
 *
 * Loads before orientation.js and app.js; both call it when they open a layer. */
const MntModal = (() => {
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), summary';
  const stack = [];
  let observer = null;
  let wired = false;

  function appRoot() { return typeof document !== 'undefined' ? document.getElementById('app') : null; }

  function visible(el) {
    return !el.hidden && (el.offsetParent !== null || (el.getClientRects && el.getClientRects().length > 0));
  }

  function focusables(dialog) {
    return Array.from(dialog.querySelectorAll(FOCUSABLE)).filter(visible);
  }

  // inert on #app while any open layer is modal.
  function syncInert() {
    const app = appRoot();
    if (!app) return;
    const anyModal = stack.some((layer) => layer.modal);
    if (anyModal) app.setAttribute('inert', '');
    else app.removeAttribute('inert');
  }

  function release(layer, restore) {
    const index = stack.indexOf(layer);
    if (index < 0) return;
    stack.splice(index, 1);
    syncInert();
    if (!stack.length && observer) { observer.disconnect(); observer = null; }
    if (restore && layer.restoreFocus && layer.restoreFocus.isConnected && typeof layer.restoreFocus.focus === 'function') {
      layer.restoreFocus.focus();
    }
  }

  function sweep() {
    // Release every layer whose dialog left the document.
    stack.slice().forEach((layer) => { if (!layer.dialog.isConnected) release(layer, false); });
  }

  function editable(el) {
    if (!el || !el.tagName) return false;
    return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  }

  function onKeydown(event) {
    const top = stack[stack.length - 1];
    if (!top) return;
    if (event.key === 'Escape') {
      if (event.defaultPrevented) return;
      if (document.querySelector('[data-menu-panel]:not(.hidden)')) return;
      if (!top.modal && editable(event.target)) return;
      event.preventDefault(); // handled: nothing else should also act on this Escape
      if (typeof top.onEscape === 'function') top.onEscape(event);
      else top.close(true);
      return;
    }
    if (event.key !== 'Tab' || !top.modal) return;
    const items = focusables(top.dialog);
    if (!items.length) { event.preventDefault(); top.dialog.focus(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!top.dialog.contains(active)) { event.preventDefault(); first.focus(); return; }
    if (event.shiftKey && (active === first || active === top.dialog)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
  }

  function open(dialog, options = {}) {
    if (!dialog) return { close() {} };
    if (!wired) { wired = true; document.addEventListener('keydown', onKeydown); }
    const layer = {
      dialog,
      modal: options.modal !== false,
      onEscape: options.onEscape,
      restoreFocus: Object.prototype.hasOwnProperty.call(options, 'restoreFocus') ? options.restoreFocus : document.activeElement,
      close(restore = true) { release(layer, restore); },
    };
    // base: true puts the layer under the others (the tour, when a pane is already open over it).
    if (options.base) stack.unshift(layer); else stack.push(layer);
    syncInert();
    if (!observer && typeof MutationObserver === 'function') {
      observer = new MutationObserver(sweep);
      observer.observe(document.body, { childList: true, subtree: true });
    }
    if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1');
    // Focus moves in only when this layer is on top: a base layer opened under a pane leaves focus in the pane.
    if (stack[stack.length - 1] === layer) {
      const target = options.initialFocus || focusables(dialog)[0] || dialog;
      if (typeof target.focus === 'function') target.focus({ preventScroll: true });
    }
    return layer;
  }

  // Tests and other code: is any layer open, is the top layer this dialog.
  function isOpen() { return stack.length > 0; }
  function isTop(dialog) { return stack.length > 0 && stack[stack.length - 1].dialog === dialog; }

  return { open, isOpen, isTop };
})();
