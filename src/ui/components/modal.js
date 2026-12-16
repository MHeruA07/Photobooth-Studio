/** Dialog modal sederhana berbasis Promise. */
import { h } from '../../core/utils.js';

export function confirmDialog({ title, message, okText = 'Ya', cancelText = 'Batal', danger = false }) {
  return new Promise((resolve) => {
    const close = (v) => { overlay.remove(); resolve(v); };
    const overlay = h('div', { class: 'modal-overlay', onclick: (e) => e.target === overlay && close(false) },
      h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
        h('h3', { class: 'modal__title' }, title),
        message ? h('p', { class: 'modal__body' }, message) : null,
        h('div', { class: 'modal__actions' },
          h('button', { class: 'btn btn--ghost', onclick: () => close(false) }, cancelText),
          h('button', { class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, onclick: () => close(true) }, okText),
        ),
      ),
    );
    document.body.append(overlay);
  });
}

/** Dialog input PIN dengan keypad layar sentuh. */
export function pinDialog({ title = 'Masukkan PIN Admin', length = 8 } = {}) {
  return new Promise((resolve) => {
    let value = '';
    const display = h('div', { class: 'pin__display' }, '');
    const render = () => { display.textContent = '•'.repeat(value.length) || ' '; };
    const close = (v) => { overlay.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const press = (k) => {
      if (k === 'del') value = value.slice(0, -1);
      else if (k === 'ok') return close(value);
      else if (value.length < length) value += k;
      render();
    };
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') press('ok');
      else if (e.key === 'Escape') close(null);
    };
    document.addEventListener('keydown', onKey);
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
    const overlay = h('div', { class: 'modal-overlay' },
      h('div', { class: 'modal modal--pin' },
        h('h3', { class: 'modal__title' }, title),
        display,
        h('div', { class: 'pin__pad' },
          keys.map((k) => h('button', {
            class: `pin__key ${k === 'ok' ? 'pin__key--ok' : ''}`,
            onclick: () => press(k),
          }, k === 'del' ? '⌫' : k === 'ok' ? 'OK' : k)),
        ),
        h('button', { class: 'btn btn--ghost btn--block', onclick: () => close(null) }, 'Batal'),
      ),
    );
    document.body.append(overlay);
    render();
  });
}
