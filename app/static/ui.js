'use strict';
/* RepoPractise UI kit: DOM helpers, icons, API client, toasts, dialogs, menus. Plain JS, no build step. */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = IS_MAC ? '⌘' : 'Ctrl';
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

/** h('div', {class, text, onclick, ...attrs}, ...children) */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = Boolean(v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

// replaceChildren() that skips null/undefined/false, like h() does (keeps conditional children tidy)
const NATIVE_REPLACE = Element.prototype.replaceChildren;
Element.prototype.replaceChildren = function replaceChildren(...kids) {
  return NATIVE_REPLACE.apply(this, kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
};

// ------------------------------------------------------------------ icons (stroke icons, 24px grid)
const ICONS = {
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  'chevron-right': '<path d="M9 18l6-6-6-6"/>',
  'chevron-down': '<path d="M6 9l6 6 6-6"/>',
  'arrow-left': '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  'arrow-right': '<path d="M5 12h14M12 5l7 7-7 7"/>',
  play: '<path d="M7 4.5l12 7.5-12 7.5z" fill="currentColor"/>',
  submit: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/>',
  more: '<circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/><circle cx="5" cy="12" r="1.2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  files: '<path d="M15 2H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/><path d="M15 2v5h5M4 8v12a2 2 0 0 0 2 2h9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 1.5v2M12 20.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1.5 12h2M20.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  rows: '<rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  reset: '<path d="M3 4v6h6"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L3 10"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  'panel-right': '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>',
  'panel-left': '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
  'panel-bottom': '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 15h18"/>',
  sparkles: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  terminal: '<path d="M4 17l6-6-6-6M12 19h8"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  bug: '<path d="M8 2l1.88 1.88M14.12 3.88L16 2M9 7.13v-1a3 3 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6zM12 20v-9M6.53 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  server: '<rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M6 6.5h.01M6 17.5h.01"/>',
  layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
  zap: '<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
  refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  code: '<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21.5h11.6a2 2 0 0 0 1.7-3L14 9V3"/><path d="M7 15h10"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
  key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>',
  filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54z"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  layers: '<path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>',
  minus: '<path d="M5 12h14"/>',
  maximize: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  'chevrons-down': '<path d="M7 13l5 5 5-5M7 6l5 5 5-5"/>',
  'chevrons-up': '<path d="M17 11l-5-5-5 5M17 18l-5-5-5 5"/>',
};
const SVG_NS = 'http://www.w3.org/2000/svg';
function icon(name, cls = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `ic ${cls}`.trim());
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = ICONS[name] || ICONS.info;
  return svg;
}

// ------------------------------------------------------------------ storage
const store = {
  get(key, fallback = null, area = localStorage) {
    try { const v = area.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value, area = localStorage) {
    try { area.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  },
  del(key, area = localStorage) { try { area.removeItem(key); } catch { /* blocked */ } },
};

// ------------------------------------------------------------------ API
let CSRF = '';
let ON_UNAUTHORIZED = () => {};

class ApiError extends Error {
  constructor(message, status, extra = {}) { super(message); this.status = status; Object.assign(this, extra); }
}

async function api(method, path, body) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      headers: { ...(CSRF ? { 'X-CSRF-Token': CSRF } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0, { network: true });
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty or not JSON */ }
  if (res.status === 401 && !path.startsWith('/auth/')) {
    ON_UNAUTHORIZED();
    throw new ApiError('Please log in.', 401, { auth: true });
  }
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  return data;
}

/** A short title and message for an error, tuned to what the server sends. */
function describeError(e) {
  const msg = (e && e.message) || 'Something went wrong.';
  switch (e && e.status) {
    case 0: return { title: 'Offline?', message: msg, retry: true };
    case 429: return { title: 'Slow down a little', message: msg };
    case 503: return { title: 'Test runners are busy', message: msg || 'Every runner is busy right now. Try again in a few seconds.', retry: true };
    case 502: return { title: 'The AI provider returned an error', message: msg };
    case 409: return { title: 'Not possible right now', message: msg };
    case 413: return { title: 'Too large', message: msg };
    case 500: return { title: 'Server error', message: msg, retry: true };
    default: return { title: 'Something went wrong', message: msg };
  }
}

/** Toast an API error (skips 401, which already shows the login page). */
function showError(e, retry) {
  if (e && e.auth) return;
  const d = describeError(e);
  toast(d.message, { kind: 'error', title: d.title, action: retry && (d.retry || e.status === 503) ? { label: 'Try again', fn: retry } : null, duration: 7000 });
}

// ------------------------------------------------------------------ text helpers
function fmtClock(s) {
  const neg = s < 0; s = Math.abs(Math.floor(s));
  const hh = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const body = hh ? `${hh}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return (neg ? '+' : '') + body;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function plural(n, one, many) { return `${n} ${n === 1 ? one : (many || one + 's')}`; }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/** Very small markdown: code fences, inline code, bold, italics, bullets, paragraphs. Input is escaped first. */
function renderMarkdown(text) {
  const blocks = [];
  let src = escapeHtml(text).replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => {
    blocks.push(`<pre><code>${code}</code></pre>`);
    return `\u0000${blocks.length - 1}\u0000`;
  });
  src = src.replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?]|$)/g, '$1<i>$2</i>');
  const out = [];
  let list = null;
  for (const line of src.split('\n')) {
    const m = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/);
    if (m) { (list = list || []).push(`<li>${m[1]}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    if (/^\u0000\d+\u0000$/.test(line.trim())) out.push(line.trim());
    else if (line.trim()) out.push(`<p>${line}</p>`);
  }
  if (list) out.push(`<ul>${list.join('')}</ul>`);
  return out.join('').replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
}

function kbd(...keys) { return keys.map((k) => h('kbd', {}, k)); }

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied to the clipboard.', { kind: 'success', duration: 1800 }); } catch {
    toast("Couldn't copy. Select the text and copy it by hand.", { kind: 'warn' });
  }
}

// ------------------------------------------------------------------ toasts
const TOAST_ICONS = { error: 'alert', success: 'check', warn: 'alert', info: 'info' };
function toast(message, { kind = 'info', title = '', action = null, duration = 4500 } = {}) {
  const box = $('#toasts');
  let timer;
  const close = () => {
    clearTimeout(timer);
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 180);
  };
  const el = h('div', { class: `toast ${kind}`, role: kind === 'error' ? 'alert' : 'status' },
    h('div', { class: 't-ic' }, icon(TOAST_ICONS[kind] || 'info', 'sm')),
    h('div', { class: 't-body' },
      title ? h('div', { class: 't-title' }, title) : null,
      h('div', { class: 't-msg' }, message),
      action ? h('div', { class: 't-actions' }, h('button', { class: 'btn small secondary', type: 'button', onclick: () => { close(); action.fn(); } }, action.label)) : null),
    h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Dismiss notification', onclick: close }, icon('x', 'sm')));
  box.append(el);
  while (box.children.length > 4) box.firstElementChild.remove();
  const arm = () => { if (duration) timer = setTimeout(close, duration); };
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('mouseleave', arm);
  arm();
  return { close };
}

// ------------------------------------------------------------------ dialogs
/** openModal({title, subtitle, body, footer, size, icon, iconKind, onClose, className}) -> {dialog, close, body} */
function openModal({ title, subtitle, body = [], footer = null, size = '', iconName = null, iconKind = '', onClose = null, labelledBy = null, closable = true } = {}) {
  const titleId = `dlg-${Math.random().toString(36).slice(2, 8)}`;
  const bodyEl = h('div', { class: 'modal-body' }, body);
  const card = h('div', { class: `modal-card ${size}` },
    title ? h('div', { class: 'modal-head' },
      iconName ? h('div', { class: `confirm-icon ${iconKind}` }, icon(iconName, 'lg')) : null,
      h('div', {}, h('h2', { id: titleId }, title), subtitle ? h('p', { class: 'muted small' }, subtitle) : null),
      closable ? h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Close', onclick: () => close() }, icon('x')) : null) : null,
    bodyEl,
    footer ? h('div', { class: 'modal-foot end' }, footer) : null);
  const dialog = h('dialog', { class: 'modal', 'aria-labelledby': labelledBy || (title ? titleId : null) }, card);
  let closed = false;
  function close(value) {
    if (closed) return;
    closed = true;
    try { dialog.close(); } catch { /* already closed */ }
    dialog.remove();
    if (onClose) onClose(value);
  }
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); if (closable) close(); });
  dialog.addEventListener('mousedown', (e) => { if (e.target === dialog && closable) close(); });
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, close, body: bodyEl, card };
}

/** Styled confirm. buttons: [{label, value, kind}] (last one gets focus). Resolves to the chosen value, or null. */
function confirmDialog({ title, message, buttons = null, danger = false, iconName = null, details = null }) {
  return new Promise((resolve) => {
    const btns = buttons || [{ label: 'Cancel', value: null, kind: 'ghost' }, { label: 'OK', value: true, kind: danger ? 'danger' : 'primary' }];
    let m;
    const els = btns.map((b) => h('button', { class: `btn ${b.kind || ''}`, type: 'button', onclick: () => m.close(b.value) }, b.icon ? icon(b.icon, 'sm') : null, b.label));
    m = openModal({
      title, size: 'narrow', iconName: iconName || (danger ? 'alert' : 'info'), iconKind: danger ? 'danger' : '',
      body: [typeof message === 'string' ? h('p', { class: 'muted' }, message) : message, details],
      footer: els,
      onClose: (v) => resolve(v === undefined ? null : v),
    });
    (els.find((e, i) => btns[i].autofocus) || els[els.length - 1]).focus();
  });
}

// ------------------------------------------------------------------ menus
let OPEN_MENU = null;
function closeMenu() {
  if (!OPEN_MENU) return;
  const { el, btn } = OPEN_MENU;
  OPEN_MENU = null;
  el.remove();
  btn.setAttribute('aria-expanded', 'false');
}
/** Toggle a dropdown menu under btn. items: [{label, icon, kbd, danger, onSelect} | 'sep' | {head: Node}] */
function toggleMenu(btn, items, { align = 'right' } = {}) {
  if (OPEN_MENU && OPEN_MENU.btn === btn) { closeMenu(); return; }
  closeMenu();
  const el = h('div', { class: 'menu', role: 'menu' });
  for (const it of items) {
    if (!it) continue;
    if (it === 'sep') { el.append(h('div', { class: 'menu-sep', role: 'separator' })); continue; }
    if (it.head) { el.append(h('div', { class: 'menu-head' }, it.head)); continue; }
    el.append(h('button', {
      class: `menu-item ${it.danger ? 'danger' : ''}`, role: 'menuitem', type: 'button', tabindex: '-1',
      onclick: () => { closeMenu(); it.onSelect(); },
    }, it.icon ? icon(it.icon) : null, h('span', {}, it.label), it.kbd ? h('kbd', {}, it.kbd) : null));
  }
  document.body.append(el);
  const r = btn.getBoundingClientRect();
  const w = el.offsetWidth;
  let left = align === 'right' ? r.right - w : r.left;
  left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
  let top = r.bottom + 6;
  if (top + el.offsetHeight > window.innerHeight - 8) top = Math.max(8, r.top - el.offsetHeight - 6);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  btn.setAttribute('aria-expanded', 'true');
  OPEN_MENU = { el, btn };
  const itemsEls = $$('.menu-item', el);
  if (itemsEls[0]) itemsEls[0].focus();
  el.addEventListener('keydown', (e) => {
    const i = itemsEls.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); itemsEls[(i + 1) % itemsEls.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); itemsEls[(i - 1 + itemsEls.length) % itemsEls.length].focus(); }
    if (e.key === 'Home') { e.preventDefault(); itemsEls[0].focus(); }
    if (e.key === 'End') { e.preventDefault(); itemsEls[itemsEls.length - 1].focus(); }
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(); btn.focus(); }
    if (e.key === 'Tab') closeMenu();
  });
}
document.addEventListener('mousedown', (e) => {
  if (OPEN_MENU && !OPEN_MENU.el.contains(e.target) && !OPEN_MENU.btn.contains(e.target)) closeMenu();
});
window.addEventListener('resize', closeMenu);

// ------------------------------------------------------------------ drag to resize
/** makeResizer(handle, {axis:'x'|'y', get(), set(px), min, max, invert, onEnd}) */
function makeResizer(handle, opts) {
  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const start = opts.axis === 'y' ? e.clientY : e.clientX;
    const startVal = opts.get();
    handle.setPointerCapture(e.pointerId);
    handle.classList.add('dragging');
    document.body.classList.add('resizing');
    if (opts.axis === 'y') document.body.classList.add('rows');
    const move = (ev) => {
      const pos = opts.axis === 'y' ? ev.clientY : ev.clientX;
      let delta = pos - start;
      if (opts.invert) delta = -delta;
      const max = typeof opts.max === 'function' ? opts.max() : opts.max;
      opts.set(Math.round(Math.max(opts.min, Math.min(max, startVal + delta))));
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      handle.classList.remove('dragging');
      document.body.classList.remove('resizing', 'rows');
      if (opts.onEnd) opts.onEnd();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });
  handle.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 40 : 12;
    const keys = opts.axis === 'y' ? { ArrowUp: 1, ArrowDown: -1 } : { ArrowRight: 1, ArrowLeft: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    let d = keys[e.key] * step;
    if (opts.invert) d = -d;
    if (opts.axis === 'y') d = -d;
    const max = typeof opts.max === 'function' ? opts.max() : opts.max;
    opts.set(Math.max(opts.min, Math.min(max, opts.get() + d)));
    if (opts.onEnd) opts.onEnd();
  });
}

// ------------------------------------------------------------------ language metadata
const LANG_META = {
  Python: { color: '#3b7bbf', fg: '#ffffff', mono: 'Py' },
  JavaScript: { color: '#f1d849', fg: '#1d1a05', mono: 'JS' },
  TypeScript: { color: '#3178c6', fg: '#ffffff', mono: 'TS' },
  SQL: { color: '#e38c00', fg: '#ffffff', mono: 'SQL' },
  Go: { color: '#00add8', fg: '#ffffff', mono: 'Go' },
  Java: { color: '#b07219', fg: '#ffffff', mono: 'Jv' },
  HTML: { color: '#e34c26', fg: '#ffffff', mono: 'H' },
};
function langMeta(lang) {
  if (LANG_META[lang]) return LANG_META[lang];
  let hsh = 0;
  for (const ch of String(lang)) hsh = (hsh * 31 + ch.charCodeAt(0)) % 360;
  return { color: `hsl(${hsh} 60% 52%)`, fg: '#fff', mono: String(lang || '?').slice(0, 2) };
}
const TRACK_ICON = { Backend: 'server', Frontend: 'layout', 'Data & SQL': 'database', Algorithms: 'cpu', Async: 'zap' };
const DIFF_ORDER = { Easy: 1, Medium: 2, Hard: 3 };

const FILE_COLORS = {
  python: ['#3b7bbf', 'py'], js: ['#e0c33a', 'js'], ts: ['#3178c6', 'ts'], json: ['#d38b19', '{}'], sql: ['#e06c9f', 'sq'],
  html: ['#e34c26', '<>'], css: ['#8f5bd6', '#'], md: ['#8a93a6', 'md'], conf: ['#6aa36a', '⚙'],
};
function fileBadge(path) {
  const lang = window.RPHighlight.langFor(path);
  const [c, t] = FILE_COLORS[lang] || ['#8a93a6', ''];
  const el = h('span', { class: 'fdot', 'aria-hidden': 'true' }, t || icon('file', 'sm'));
  el.style.setProperty('--fc', c);
  if (!t) { el.style.background = 'transparent'; }
  return el;
}
