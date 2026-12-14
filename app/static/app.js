'use strict';
/* RepoPractise front end: accounts, AI settings, home page, routing. Plain JS, no build step.
   Loads after ui.js (helpers) and workspace.js (the challenge screen). */

let ME = null;
const view = $('#view');

// ------------------------------------------------------------------ theme
function currentTheme() { return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem('rp.theme', t); } catch { /* blocked */ }
  const b = $('#theme-toggle');
  b.replaceChildren(icon(t === 'light' ? 'moon' : 'sun'));
  b.setAttribute('aria-label', t === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
  b.title = t === 'light' ? 'Dark theme' : 'Light theme';
}
$('#theme-toggle').onclick = () => applyTheme(currentTheme() === 'light' ? 'dark' : 'light');
applyTheme(currentTheme());

// ------------------------------------------------------------------ top bar
function setTopbar(content) {
  const slot = $('#topbar-slot');
  slot.replaceChildren(...(content ? [content] : []));
  document.body.classList.toggle('ws-mode', Boolean(content));
}

// ------------------------------------------------------------------ AI settings
const AI = {
  providers: [],
  hintBudget: 12,
  levels: { 1: 1, 2: 2, 3: 3 },
  modes: null, defaultMode: 'medium', budgetMin: 0, budgetMax: 30,
  get settings() { return store.get(`rp.ai.${ME ? ME.username : ''}`, {}) || {}; },
  set settings(v) { store.set(`rp.ai.${ME ? ME.username : ''}`, v); },
  get keyName() { return `rp.key.${ME ? ME.username : ''}`; },
  get key() {
    try { return sessionStorage.getItem(this.keyName) || localStorage.getItem(this.keyName) || ''; } catch { return ''; }
  },
  saveKey(key, remember) {
    try {
      sessionStorage.removeItem(this.keyName); localStorage.removeItem(this.keyName);
      if (key) (remember ? localStorage : sessionStorage).setItem(this.keyName, key);
    } catch { /* storage blocked */ }
  },
  provider(id) { return this.providers.find((p) => p.id === id); },
  cost(level) { return Number(this.levels[level] ?? this.levels[String(level)] ?? level); },
  ready() {
    const s = this.settings; const p = this.provider(s.provider);
    return Boolean(p && s.model && (!p.needs_key || this.key) && (!p.needs_base_url || s.base_url));
  },
  label() {
    const s = this.settings; const p = this.provider(s.provider);
    return p ? `${p.label} · ${s.model}` : '';
  },
};

function refreshAiStatus() {
  const pill = $('#ai-status');
  const ready = AI.ready();
  pill.className = `ai-pill ${ready ? 'ok' : ''} ${ME ? '' : 'hidden'}`;
  pill.replaceChildren(h('i', { class: 'dot' }), h('span', {}, ready ? `Coach: ${AI.label()}` : 'Set up AI coach'));
  pill.setAttribute('aria-label', ready ? `AI coach: ${AI.label()}. Open settings` : 'AI coach not set up. Open settings');
  if (typeof WS !== 'undefined') WS.onAiChange();
}

function setMsg(text, kind = '') {
  const m = $('#s-msg');
  m.textContent = text;
  m.className = `field-msg ${kind}`;
}

function openSettings() {
  if (!AI.providers.length) { toast("The AI providers list didn't load. Reload the page and try again.", { kind: 'warn' }); return; }
  const s = AI.settings;
  const sel = $('#s-provider');
  sel.replaceChildren(...AI.providers.map((p) => h('option', { value: p.id }, p.label)));
  sel.value = s.provider && AI.provider(s.provider) ? s.provider : (AI.provider('gemini') ? 'gemini' : AI.providers[0].id);
  $('#s-key').value = AI.key;
  $('#s-key').type = 'password'; $('#s-show').textContent = 'Show'; $('#s-show').setAttribute('aria-pressed', 'false');
  $('#s-remember').checked = Boolean(s.remember);
  $('#s-base').value = s.base_url || '';
  $('#s-model-manual').value = '';
  const msel = $('#s-model');
  msel.replaceChildren(h('option', { value: '' }, 'load models first, or type one'));
  if (s.model) { msel.append(h('option', { value: s.model }, s.model)); msel.value = s.model; }
  setMsg('');
  onProviderChange(false);
  const d = $('#settings');
  if (!d.open) d.showModal();
  (AI.key ? $('#s-model') : $('#s-key')).focus();
}

function onProviderChange(clearModels = true) {
  const p = AI.provider($('#s-provider').value);
  if (!p) return;
  $('#s-base-wrap').classList.toggle('hidden', !(p.needs_base_url || p.id === 'ollama'));
  if (p.id === 'ollama' && !$('#s-base').value) $('#s-base').value = p.default_base_url;
  $('#s-key').placeholder = p.needs_key ? (p.key_hint ? `paste your key (${p.key_hint})` : 'paste your key') : 'not needed for this provider';
  const link = $('#s-keys-link');
  link.classList.toggle('hidden', !p.keys_url);
  link.href = p.keys_url || '#';
  if (clearModels) {
    $('#s-model').replaceChildren(h('option', { value: '' }, 'load models first, or type one'));
    setMsg('');
  }
}

async function loadModels() {
  const btn = $('#s-load');
  setMsg('Asking the provider for its models…');
  btn.disabled = true;
  btn.replaceChildren(h('span', { class: 'spin' }), 'Loading');
  try {
    const data = await api('POST', '/ai/models', {
      provider: $('#s-provider').value, api_key: $('#s-key').value.trim(), base_url: $('#s-base').value.trim(),
    });
    const msel = $('#s-model');
    const prev = AI.settings.model;
    msel.replaceChildren(...data.models.map((m) => h('option', { value: m.id }, m.label === m.id ? m.id : `${m.label} (${m.id})`)));
    if (prev && data.models.some((m) => m.id === prev)) msel.value = prev;
    setMsg(data.models.length ? `${plural(data.models.length, 'model')} found. Your key works.` : 'The key works, but no chat models were listed. Type a model id.', 'ok');
  } catch (e) {
    if (e.auth) return;
    setMsg(e.message, 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Load models';
  }
}

function saveSettings() {
  const p = AI.provider($('#s-provider').value);
  const model = $('#s-model-manual').value.trim() || $('#s-model').value;
  const remember = $('#s-remember').checked;
  const key = $('#s-key').value.trim();
  if (p.needs_key && !key) { setMsg('Paste your API key.', 'err'); $('#s-key').focus(); return; }
  if (p.needs_base_url && !$('#s-base').value.trim()) { setMsg('Enter the base URL of your server.', 'err'); $('#s-base').focus(); return; }
  if (!model) { setMsg('Pick a model from the list, or type a model id.', 'err'); return; }
  AI.settings = { provider: p.id, model, remember, base_url: $('#s-base').value.trim() };
  AI.saveKey(key, remember);
  $('#settings').close();
  refreshAiStatus();
  toast(`The coach will use ${p.label} · ${model}.`, { kind: 'success', title: 'AI coach ready', duration: 3000 });
}

$('#ai-status').onclick = openSettings;
$('#s-provider').onchange = () => onProviderChange(true);
$('#s-load').onclick = loadModels;
$('#s-save').onclick = saveSettings;
$('#settings-form').addEventListener('submit', (e) => { e.preventDefault(); saveSettings(); });
$('#s-close').onclick = () => $('#settings').close();
$('#s-x').replaceChildren(icon('x'));
$('#s-x').onclick = () => $('#settings').close();
$('#settings').addEventListener('mousedown', (e) => { if (e.target === $('#settings')) $('#settings').close(); });
$('#s-show').onclick = () => {
  const k = $('#s-key');
  k.type = k.type === 'password' ? 'text' : 'password';
  $('#s-show').textContent = k.type === 'password' ? 'Show' : 'Hide';
  $('#s-show').setAttribute('aria-pressed', String(k.type !== 'password'));
};
$('#s-clear').onclick = () => {
  AI.saveKey('', false);
  $('#s-key').value = '';
  setMsg('Key removed from this browser.', 'ok');
  refreshAiStatus();
};

// ------------------------------------------------------------------ account
function accountMenu() {
  const btn = $('#open-account');
  toggleMenu(btn, [
    { head: [h('div', { style: 'font-weight:650' }, ME.username), h('div', { class: 'tiny faint' }, 'Signed in')] },
    { label: 'Account & password', icon: 'user', onSelect: openAccount },
    { label: 'AI coach settings', icon: 'sparkles', onSelect: openSettings },
    { label: currentTheme() === 'light' ? 'Dark theme' : 'Light theme', icon: currentTheme() === 'light' ? 'moon' : 'sun', onSelect: () => applyTheme(currentTheme() === 'light' ? 'dark' : 'light') },
    { label: 'Keyboard shortcuts', icon: 'keyboard', kbd: '?', onSelect: showShortcuts },
    'sep',
    { label: 'Log out', icon: 'logout', danger: true, onSelect: logout },
  ]);
}
$('#open-account').onclick = accountMenu;

function openAccount() {
  const cur = h('input', { type: 'password', autocomplete: 'current-password', id: 'acc-cur' });
  const nw = h('input', { type: 'password', autocomplete: 'new-password', id: 'acc-new', minlength: '8' });
  const delPw = h('input', { type: 'password', autocomplete: 'current-password', id: 'acc-del' });
  const pwMsg = h('div', { class: 'field-msg', role: 'status' });
  const delMsg = h('div', { class: 'field-msg', role: 'status' });
  const changeBtn = h('button', { class: 'btn primary', type: 'button' }, 'Change password');
  const delBtn = h('button', { class: 'btn danger', type: 'button' }, icon('trash', 'sm'), 'Delete my account');
  changeBtn.onclick = async () => {
    pwMsg.textContent = ''; pwMsg.className = 'field-msg';
    if (nw.value.length < 8) { pwMsg.textContent = 'The new password needs at least 8 characters.'; pwMsg.className = 'field-msg err'; nw.focus(); return; }
    changeBtn.disabled = true;
    try {
      await api('POST', '/account/password', { current: cur.value, new: nw.value });
      pwMsg.textContent = 'Password changed. Other devices were logged out.'; pwMsg.className = 'field-msg ok';
      cur.value = ''; nw.value = '';
      await loadMe();
    } catch (e) { if (!e.auth) { pwMsg.textContent = e.message; pwMsg.className = 'field-msg err'; } } finally { changeBtn.disabled = false; }
  };
  const m = openModal({
    title: 'Your account',
    subtitle: `Signed in as ${ME.username}`,
    iconName: 'user',
    body: [
      h('div', { class: 'acct-section' },
        h('h3', {}, 'Change password'),
        h('p', { class: 'small muted' }, 'Other devices are logged out when you change it.'),
        h('div', { class: 'field' }, h('label', { for: 'acc-cur' }, 'Current password'), cur),
        h('div', { class: 'field' }, h('label', { for: 'acc-new' }, 'New password'), nw, h('div', { class: 'field-hint' }, 'At least 8 characters.')),
        h('div', { class: 'row' }, changeBtn, pwMsg)),
      h('div', { class: 'acct-section danger' },
        h('h3', {}, 'Delete account'),
        h('p', { class: 'small muted' }, 'Deletes your account, your progress and your saved code from this server. This cannot be undone.'),
        h('div', { class: 'field' }, h('label', { for: 'acc-del' }, 'Password'), delPw),
        h('div', { class: 'row' }, delBtn, delMsg)),
    ],
  });
  delBtn.onclick = async () => {
    delMsg.textContent = '';
    if (!delPw.value) { delMsg.textContent = 'Enter your password first.'; delMsg.className = 'field-msg err'; delPw.focus(); return; }
    const ok = await confirmDialog({
      title: 'Delete your account?', danger: true,
      message: 'Your account, progress and saved code will be deleted for good.',
      buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Delete for good', value: true, kind: 'danger' }],
    });
    if (!ok) return;
    delBtn.disabled = true;
    try {
      await api('POST', '/account/delete', { password: delPw.value });
      AI.saveKey('', false);
      m.close();
      WS.discardAll();
      toast('Your account was deleted.', { kind: 'success' });
      showAuth('signup');
    } catch (e) { if (!e.auth) { delMsg.textContent = e.message; delMsg.className = 'field-msg err'; } } finally { delBtn.disabled = false; }
  };
}

function showShortcuts() {
  const rows = [
    ['Save the file', [MOD, 'S']],
    ['Run the tests', [MOD, 'Enter']],
    ['Indent / outdent lines', ['Tab'], ['Shift', 'Tab']],
    ['Toggle line comment', [MOD, '/']],
    ['Toggle the sidebar', [MOD, 'B']],
    ['Toggle the results panel', [MOD, 'J']],
    ['Toggle the Debug Coach', [MOD, 'I']],
    ['Send a coach message', ['Enter']],
    ['New line in a coach message', ['Shift', 'Enter']],
    ['Search challenges (home)', ['/']],
    ['Show this list', ['?']],
  ];
  openModal({
    title: 'Keyboard shortcuts', iconName: 'keyboard', size: 'narrow',
    body: h('table', { class: 'kbd-table' }, h('tbody', {}, rows.map(([label, ...combos]) => h('tr', {},
      h('td', {}, label),
      h('td', {}, combos.map((c, i) => [i ? h('span', { class: 'faint small' }, ' or ') : null, ...c.map((k, j) => [j ? ' ' : null, h('kbd', {}, k)])])))))),
  });
}

async function logout() {
  if (WS.hasDirty()) {
    const ok = await confirmDialog({
      title: 'Log out with unsaved changes?', danger: true,
      message: 'Some open files have changes that are not saved yet.',
      buttons: [{ label: 'Cancel', value: null, kind: 'ghost' }, { label: 'Discard and log out', value: 'discard', kind: 'danger' }, { label: 'Save and log out', value: 'save', kind: 'primary' }],
    });
    if (!ok) return;
    if (ok === 'save' && !(await WS.saveAll())) return;
  }
  WS.discardAll();
  if (ME) { try { sessionStorage.removeItem(AI.keyName); } catch { /* blocked */ } }
  try { await api('POST', '/auth/logout', {}); } catch { /* already logged out */ }
  showAuth('login');
}

async function loadMe() {
  const me = await api('GET', '/me');
  ME = me; CSRF = me.csrf;
}

function setSignedIn(on) {
  $('#account-wrap').classList.toggle('hidden', !on);
  $('#open-account').textContent = on && ME ? ME.username.slice(0, 1) : '';
  $('#open-account').title = on && ME ? `Account: ${ME.username}` : '';
  refreshAiStatus();
}

// ------------------------------------------------------------------ auth page
async function showAuth(mode = 'login') {
  WS.teardown();
  setTopbar(null);
  ME = null; CSRF = ''; setSignedIn(false);
  let cfg = { signup_open: true, invite_required: false };
  try { cfg = await api('GET', '/config'); } catch { /* keep defaults */ }
  if (!cfg.signup_open) mode = 'login';
  const signup = mode === 'signup';

  const banner = h('div', { class: 'banner err hidden', role: 'alert' });
  const field = (id, labelText, input, hint) => {
    const err = h('div', { class: 'field-err hidden', id: `${id}-err` });
    input.id = id;
    input.setAttribute('aria-describedby', `${id}-err${hint ? ` ${id}-hint` : ''}`);
    return { wrap: h('div', { class: 'field' }, h('label', { for: id }, labelText), input, hint ? h('div', { class: 'field-hint', id: `${id}-hint` }, hint) : null, err), err, input };
  };
  const setErr = (f, text) => {
    f.err.replaceChildren(...(text ? [icon('alert', 'sm'), text] : []));
    f.err.classList.toggle('hidden', !text);
    f.input.setAttribute('aria-invalid', text ? 'true' : 'false');
    const hint = f.wrap.querySelector('.field-hint');
    if (hint) hint.classList.toggle('hidden', Boolean(text));
  };
  const user = field('a-user', 'Username', h('input', { autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: 24, required: true }),
    signup ? '3 to 24 characters: lowercase letters, digits and _.' : null);
  const passInput = h('input', { type: 'password', autocomplete: signup ? 'new-password' : 'current-password', maxlength: 200, required: true });
  const eye = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Show password', 'aria-pressed': 'false' }, icon('eye', 'sm'));
  eye.onclick = () => {
    const show = passInput.type === 'password';
    passInput.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(show));
    eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  };
  const pass = field('a-pass', 'Password', passInput, signup ? 'At least 8 characters.' : null);
  const pwWrap = h('div', { class: 'pw-wrap' });
  pass.wrap.insertBefore(pwWrap, passInput);
  pwWrap.append(passInput, eye);
  const invite = signup && cfg.invite_required ? field('a-invite', 'Invite code', h('input', { autocomplete: 'off', spellcheck: 'false', required: true })) : null;
  const submit = h('button', { class: 'btn primary lg block', type: 'submit' }, signup ? 'Create account' : 'Log in');

  const validate = () => {
    let ok = true;
    const u = user.input.value.trim().toLowerCase();
    if (!u) { setErr(user, 'Enter your username.'); ok = false; } else if (signup && !/^[a-z0-9_]{3,24}$/.test(u)) { setErr(user, 'Use 3 to 24 characters: lowercase letters, digits and _.'); ok = false; } else setErr(user, '');
    if (!passInput.value) { setErr(pass, 'Enter your password.'); ok = false; } else if (signup && passInput.value.length < 8) { setErr(pass, 'Use at least 8 characters.'); ok = false; } else setErr(pass, '');
    if (invite) { if (!invite.input.value.trim()) { setErr(invite, 'Enter the invite code.'); ok = false; } else setErr(invite, ''); }
    return ok;
  };
  for (const f of [user, pass, invite]) if (f) f.input.addEventListener('input', () => { if (f.input.getAttribute('aria-invalid') === 'true') validate(); });

  const form = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    banner.classList.add('hidden');
    if (!validate()) { const bad = [user, pass, invite].find((f) => f && f.input.getAttribute('aria-invalid') === 'true'); if (bad) bad.input.focus(); return; }
    submit.disabled = true;
    submit.replaceChildren(h('span', { class: 'spin' }), signup ? 'Creating account…' : 'Logging in…');
    try {
      const body = { username: user.input.value.trim(), password: passInput.value };
      if (signup) body.invite_code = invite ? invite.input.value.trim() : '';
      await api('POST', signup ? '/auth/signup' : '/auth/login', body);
      await boot();
    } catch (err) {
      const t = err.message || 'Something went wrong.';
      if (invite && /invite/i.test(t)) { setErr(invite, t); invite.input.focus(); } else if (signup && /username/i.test(t)) { setErr(user, t); user.input.focus(); } else if (signup && /password/i.test(t)) { setErr(pass, t); passInput.focus(); } else {
        banner.replaceChildren(icon('alert'), h('div', { class: 'grow' }, t));
        banner.classList.remove('hidden');
      }
    } finally {
      submit.disabled = false;
      submit.textContent = signup ? 'Create account' : 'Log in';
    }
  } }, banner, user.wrap, pass.wrap, invite ? invite.wrap : null, submit);

  const switcher = cfg.signup_open ? h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Log in or sign up' },
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(!signup), onclick: () => { if (signup) showAuth('login'); } }, 'Log in'),
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(signup), onclick: () => { if (!signup) showAuth('signup'); } }, 'Sign up')) : null;

  const brand = h('section', { class: 'auth-brand', 'aria-label': 'About RepoPractise' },
    h('div', { class: 'auth-langs' }, ['Python', 'JavaScript', 'TypeScript', 'SQL'].map((l) => {
      const b = h('span', { class: 'badge lang' }, l); b.style.setProperty('--lang', langMeta(l).color); return b;
    })),
    h('h1', {}, 'Crack the ', h('em', {}, 'repo-debugging round'), ' before the real one.'),
    h('p', { class: 'lead' }, 'Real codebases with planted bugs, failing tests and a ticking clock, just like the debugging rounds in placement drives. Fix the code, not the tests.'),
    h('ul', { class: 'auth-points' },
      h('li', {}, h('span', { class: 'pi' }, icon('bug')), h('div', {}, h('b', {}, 'Realistic bug tickets'), h('span', {}, 'Symptoms, not causes. Read, reproduce, fix.'))),
      h('li', {}, h('span', { class: 'pi' }, icon('shield')), h('div', {}, h('b', {}, 'Hidden checks and a timer'), h('span', {}, 'Scored on correctness, time and independence.'))),
      h('li', {}, h('span', { class: 'pi' }, icon('sparkles')), h('div', {}, h('b', {}, 'A coach that only gives hints'), h('span', {}, 'Nudge, locate or explain, with your own AI key.'))),
      h('li', {}, h('span', { class: 'pi' }, icon('layers')), h('div', {}, h('b', {}, 'Pick your stack'), h('span', {}, 'Backend, frontend, SQL, algorithms and async tracks.')))),
    h('div', { class: 'auth-term', 'aria-hidden': 'true' },
      h('div', { class: 'bar' }, h('i'), h('i'), h('i')),
      h('pre', {},
        h('span', { class: 'd' }, '$ python -m pytest -q\n'),
        h('span', { class: 'f' }, 'FAILED tests/test_cart.py::test_new_carts_are_independent\n'),
        h('span', { class: 'f' }, 'FAILED tests/test_money.py::test_tax_rounds_half_up\n'),
        h('span', { class: 'd' }, '# ...fix two lines of library code...\n'),
        h('span', { class: 'p' }, '12 passed in 0.41s  ✓ all tickets fixed'))));

  const card = h('div', { class: 'auth-card' },
    switcher,
    h('h2', {}, signup ? 'Create your account' : 'Welcome back'),
    h('p', { class: 'sub' }, signup ? 'Free practice. Your code, timer and scores stay in your account.' : 'Log in to pick up where you left off.'),
    form,
    h('p', { class: 'foot' }, signup ? 'Your AI key stays in your browser. The server only passes it on to the provider you pick and never saves it.' : 'Forgot your password? Ask whoever runs this site to reset it.'));

  view.replaceChildren(h('div', { class: 'auth' }, brand, h('div', { class: 'auth-form-wrap' }, card)));
  user.input.focus();
}
ON_UNAUTHORIZED = () => showAuth();

// ------------------------------------------------------------------ home
const DEFAULT_F = { q: '', lang: 'All', track: 'All', diff: 'All', status: 'All', sort: 'rec', view: 'grid' };
const SORTS = { rec: 'Recommended', easy: 'Easiest first', hard: 'Hardest first', short: 'Shortest first' };
const STATUSES = { All: 'All', new: 'Not started', progress: 'In progress', solved: 'Solved' };
const TRACK_ORDER = ['Backend', 'Frontend', 'Data & SQL', 'Algorithms', 'Async'];
const HOME = { all: null, f: { ...DEFAULT_F }, els: null };

function readFilters() {
  const q = location.hash.includes('?') ? location.hash.slice(location.hash.indexOf('?') + 1) : '';
  const params = new URLSearchParams(q);
  const saved = store.get('rp.filters', {}) || {};
  const f = { ...DEFAULT_F };
  const src = [...params.keys()].length ? Object.fromEntries(params.entries()) : saved;
  for (const k of Object.keys(DEFAULT_F)) if (typeof src[k] === 'string') f[k] = src[k];
  if (!SORTS[f.sort]) f.sort = 'rec';
  if (!STATUSES[f.status]) f.status = 'All';
  if (!['grid', 'grouped'].includes(f.view)) f.view = 'grid';
  return f;
}
function writeFilters() {
  const f = HOME.f;
  store.set('rp.filters', f);
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== DEFAULT_F[k]) params.set(k, v);
  const qs = params.toString();
  const target = '#/' + (qs ? `?${qs}` : '');
  if (location.hash !== target && !(location.hash === '' && target === '#/')) {
    history.replaceState(null, '', target);
    ROUTER.current = location.hash;
  }
}
function filtersActive() {
  const f = HOME.f;
  return f.q || f.lang !== 'All' || f.track !== 'All' || f.diff !== 'All' || f.status !== 'All';
}
function statusOf(c) { return c.solved ? 'solved' : c.started ? 'progress' : 'new'; }
function matches(c, f, skip = '') {
  if (skip !== 'lang' && f.lang !== 'All' && c.language !== f.lang) return false;
  if (skip !== 'track' && f.track !== 'All' && c.track !== f.track) return false;
  if (skip !== 'diff' && f.diff !== 'All' && c.difficulty !== f.diff) return false;
  if (skip !== 'status' && f.status !== 'All' && statusOf(c) !== f.status) return false;
  if (f.q) {
    const hay = [c.title, c.summary, c.framework, c.stack, c.language, c.track, ...(c.skills || [])].join(' ').toLowerCase();
    if (!f.q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false;
  }
  return true;
}
function sortChallenges(list, sort) {
  const idx = new Map(HOME.all.map((c, i) => [c.id, i]));
  const d = (c) => DIFF_ORDER[c.difficulty] || 2;
  const rank = (c) => (c.started && !c.solved ? 0 : !c.started ? 1 : 2);
  const by = {
    rec: (a, b) => rank(a) - rank(b) || d(a) - d(b) || idx.get(a.id) - idx.get(b.id),
    easy: (a, b) => d(a) - d(b) || a.time_limit_min - b.time_limit_min || idx.get(a.id) - idx.get(b.id),
    hard: (a, b) => d(b) - d(a) || b.time_limit_min - a.time_limit_min || idx.get(a.id) - idx.get(b.id),
    short: (a, b) => a.time_limit_min - b.time_limit_min || d(a) - d(b) || idx.get(a.id) - idx.get(b.id),
  }[sort] || (() => 0);
  return [...list].sort(by);
}

function skeletonCards(n = 6) {
  return h('div', { class: 'cgrid', 'aria-busy': 'true', 'aria-label': 'Loading challenges' }, Array.from({ length: n }, () => h('div', { class: 'skel' },
    h('div', { style: 'display:flex;gap:10px;align-items:center' }, h('i', { style: 'width:38px;height:38px;border-radius:10px' }), h('div', { style: 'flex:1;display:flex;flex-direction:column;gap:6px' }, h('i', { style: 'width:40%' }), h('i', { style: 'width:60%;height:10px' }))),
    h('i', { style: 'width:80%;height:16px' }), h('i', { style: 'width:95%' }), h('i', { style: 'width:70%' }),
    h('div', { style: 'display:flex;gap:6px' }, h('i', { style: 'width:60px;height:20px' }), h('i', { style: 'width:80px;height:20px' }), h('i', { style: 'width:50px;height:20px' })),
    h('i', { style: 'margin-top:auto;width:100%;height:6px' }))));
}

function challengeCard(c) {
  const lm = langMeta(c.language);
  const st = statusOf(c);
  const pct = c.ticket_count ? Math.round((100 * c.tickets_fixed) / c.ticket_count) : 0;
  const ribbon = c.solved ? h('span', { class: 'ribbon solved' }, icon('check', 'sm'), 'Solved')
    : c.revealed ? h('span', { class: 'ribbon revealed' }, icon('eye', 'sm'), 'Solution viewed')
      : c.started ? h('span', { class: 'ribbon progress' }, 'In progress') : null;
  const skills = c.skills || [];
  const card = h('a', {
    class: 'ccard', href: `#/c/${encodeURIComponent(c.id)}`,
    'aria-label': `${c.title}. ${c.language}, ${c.framework}, ${c.difficulty}, ${c.time_limit_min} minutes, ${c.ticket_count} tickets. ${STATUSES[st]}.`,
  },
  h('div', { class: 'ccard-top' },
    h('span', { class: 'mono-tile', 'aria-hidden': 'true' }, lm.mono),
    h('div', { class: 'meta' }, h('div', { class: 'l1' }, c.language), h('div', { class: 'l2' }, `${c.framework} · ${c.track}`))),
  ribbon,
  h('h3', {}, c.title),
  c.summary ? h('p', { class: 'summary' }, c.summary) : null,
  skills.length ? h('div', { class: 'skills' }, skills.slice(0, 4).map((s) => h('span', { class: 'tag' }, s)), skills.length > 4 ? h('span', { class: 'tag' }, `+${skills.length - 4}`) : null) : null,
  h('div', { class: 'facts' },
    h('span', { class: `badge ${String(c.difficulty).toLowerCase()}` }, c.difficulty),
    h('span', {}, icon('clock', 'sm'), `${c.time_limit_min} min`),
    h('span', {}, icon('bug', 'sm'), plural(c.ticket_count, 'ticket'))),
  h('div', { class: 'ccard-foot' },
    h('div', { class: 'pbar' },
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(c.ticket_count), 'aria-valuenow': String(c.tickets_fixed), 'aria-label': 'Tickets fixed' }, h('i', { style: `width:${pct}%` })),
      h('div', { class: 'lbl' }, h('span', {}, h('b', {}, `${c.tickets_fixed}/${c.ticket_count}`), ' fixed'),
        h('span', {}, c.best_score !== null && c.best_score !== undefined ? ['Best ', h('b', {}, String(c.best_score))] : 'No score yet'))),
    h('span', { class: `cta ${st === 'new' ? 'start' : ''}` }, st === 'solved' ? 'Review' : st === 'progress' ? 'Continue' : 'Start', icon('arrow-right', 'sm'))));
  card.style.setProperty('--lang', lm.color);
  card.style.setProperty('--lang-fg', lm.fg);
  return card;
}

function homeStats(all) {
  const solved = all.filter((c) => c.solved).length;
  const fixed = all.reduce((a, c) => a + (c.tickets_fixed || 0), 0);
  const tickets = all.reduce((a, c) => a + (c.ticket_count || 0), 0);
  const scored = all.filter((c) => c.best_score !== null && c.best_score !== undefined);
  const best = scored.length ? Math.max(...scored.map((c) => c.best_score)) : null;
  const avg = scored.length ? Math.round(scored.reduce((a, c) => a + c.best_score, 0) / scored.length) : null;
  const inProgress = all.filter((c) => c.started && !c.solved);
  const tile = (k, iconName, color, value, small, pct) => {
    const el = h('div', { class: 'stat' },
      h('div', { class: 'k' }, icon(iconName, 'sm'), k),
      h('div', { class: 'v' }, value, small ? h('small', {}, small) : null),
      pct !== null && pct !== undefined ? h('div', { class: 'mini' }, h('i', { style: `width:${pct}%` })) : null);
    el.style.setProperty('--sc', color);
    return el;
  };
  return {
    inProgress,
    tiles: h('div', { class: 'stats' },
      tile('Challenges solved', 'trophy', 'var(--green)', String(solved), `/ ${all.length}`, all.length ? (100 * solved) / all.length : 0),
      tile('Tickets fixed', 'bug', 'var(--amber)', String(fixed), `/ ${tickets}`, tickets ? (100 * fixed) / tickets : 0),
      tile('Best score', 'star', 'var(--accent)', best === null ? '–' : String(best), avg === null ? 'no submissions yet' : `avg ${avg}`, best),
      tile('In progress', 'clock', 'var(--blue)', String(inProgress.length), inProgress.length ? 'keep going' : 'nothing open', null)),
  };
}

function renderHero(all) {
  const { tiles, inProgress } = homeStats(all);
  const next = inProgress[0] || sortChallenges(all.filter((c) => !c.solved), 'easy')[0];
  const fresh = !all.some((c) => c.started);
  const main = h('div', { class: 'hero-main' },
    h('div', { class: 'eyebrow' }, 'Repo debugging practice'),
    h('h1', {}, fresh ? `Ready for your first round, ${ME.username}?` : `Welcome back, ${ME.username}`),
    h('p', {}, 'Pick a buggy codebase in your stack, read the tickets, fix the code and beat the hidden checks before the timer runs out.'),
    h('div', { class: 'row' },
      next ? h('a', { class: 'btn primary', href: `#/c/${encodeURIComponent(next.id)}` }, icon(inProgress[0] ? 'play' : 'arrow-right', 'sm'),
        inProgress[0] ? `Continue: ${next.title}` : `Start with: ${next.title}`) : h('span', { class: 'badge solved' }, icon('trophy', 'sm'), 'Every challenge solved'),
      AI.ready() ? null : h('button', { class: 'btn', type: 'button', onclick: openSettings }, icon('sparkles', 'sm'), 'Set up the AI coach')));
  return h('section', { class: 'hero', 'aria-label': 'Your progress' }, main, tiles);
}

function howStrip() {
  if (store.get('rp.how.hidden', false)) return null;
  const steps = [
    ['Read the tickets', 'Bug reports describe symptoms, not causes.'],
    ['Run the tests', 'Read the failing assertions and the trace.'],
    ['Fix the code', 'Edit here, or download and work locally.'],
    ['Submit', 'Hidden checks catch fixes that only fit one test.'],
  ];
  const strip = h('section', { class: 'how', 'aria-label': 'How it works' },
    steps.map(([b, s], i) => [i ? h('span', { class: 'arrow' }, icon('chevron-right', 'sm')) : null,
      h('div', { class: 'step' }, h('span', { class: 'n' }, String(i + 1)), h('div', {}, h('b', {}, b), h('span', {}, s)))]),
    h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Hide how it works', title: 'Hide', onclick: () => { store.set('rp.how.hidden', true); strip.remove(); } }, icon('x', 'sm')));
  return strip;
}

function chipGroup(label, key, values, counts, metaFn) {
  return h('div', { class: 'chips', role: 'group', 'aria-label': label },
    h('span', { class: 'lbl' }, label),
    ['All', ...values].map((v) => {
      const pressed = HOME.f[key] === v;
      const n = counts[v] || 0;
      const chip = h('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(pressed), disabled: !pressed && v !== 'All' && !n,
        onclick: () => { HOME.f[key] = v; updateHome(); },
      }, metaFn && v !== 'All' ? h('i', { class: 'ldot' }) : (v !== 'All' && key === 'track' ? icon(TRACK_ICON[v] || 'layers', 'sm') : null), v, h('span', { class: 'count' }, String(n)));
      if (metaFn && v !== 'All') chip.style.setProperty('--lang', metaFn(v).color);
      return chip;
    }));
}

function updateHome() {
  if (!HOME.all || !HOME.els) return;
  writeFilters();
  const f = HOME.f;
  const all = HOME.all;
  const { facets, results, meta, statusSeg, diffSeg, viewSeg } = HOME.els;
  const langs = [...new Set(all.map((c) => c.language))].sort();
  const tracks = [...new Set(all.map((c) => c.track))].sort((a, b) => (TRACK_ORDER.indexOf(a) + 1 || 99) - (TRACK_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b));
  const count = (key) => {
    const out = { All: 0 };
    for (const c of all) if (matches(c, f, key)) { out.All++; out[c[key === 'lang' ? 'language' : key]] = (out[c[key === 'lang' ? 'language' : key]] || 0) + 1; }
    return out;
  };
  facets.replaceChildren(
    h('div', { class: 'filter-row scroll' }, chipGroup('Language', 'lang', langs, count('lang'), langMeta)),
    h('div', { class: 'filter-row scroll' }, chipGroup('Track', 'track', tracks, count('track'))));
  for (const b of $$('button', statusSeg)) b.setAttribute('aria-pressed', String(b.dataset.v === f.status));
  for (const b of $$('button', diffSeg)) b.setAttribute('aria-pressed', String(b.dataset.v === f.diff));
  for (const b of $$('button', viewSeg)) b.setAttribute('aria-pressed', String(b.dataset.v === f.view));
  HOME.els.sort.value = f.sort;
  if (HOME.els.search.value !== f.q) HOME.els.search.value = f.q;

  const list = sortChallenges(all.filter((c) => matches(c, f)), f.sort);
  meta.replaceChildren(
    h('span', {}, list.length === all.length ? `${plural(all.length, 'challenge')}` : `Showing ${list.length} of ${all.length} challenges`),
    filtersActive() ? h('button', { class: 'btn ghost small', type: 'button', onclick: clearFilters }, icon('x', 'sm'), 'Clear filters') : null);
  if (!list.length) {
    results.replaceChildren(h('div', { class: 'empty-state' },
      h('div', { class: 'ei' }, icon('search', 'xl')),
      h('h3', {}, 'No challenges match'),
      h('p', {}, 'Try another search, or loosen a filter.'),
      h('button', { class: 'btn primary', type: 'button', onclick: clearFilters }, 'Clear filters')));
    return;
  }
  if (f.view === 'grouped') {
    const groups = new Map();
    for (const c of list) { if (!groups.has(c.track)) groups.set(c.track, []); groups.get(c.track).push(c); }
    const order = [...groups.keys()].sort((a, b) => (TRACK_ORDER.indexOf(a) + 1 || 99) - (TRACK_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b));
    results.replaceChildren(...order.map((t) => h('section', { 'aria-label': t },
      h('h2', { class: 'group-head' }, h('span', { class: 'gi' }, icon(TRACK_ICON[t] || 'layers', 'sm')), t, h('span', { class: 'count' }, String(groups.get(t).length))),
      h('div', { class: 'cgrid' }, groups.get(t).map(challengeCard)))));
  } else {
    results.replaceChildren(h('div', { class: 'cgrid' }, list.map(challengeCard)));
  }
}
function clearFilters() {
  HOME.f = { ...DEFAULT_F, sort: HOME.f.sort, view: HOME.f.view };
  updateHome();
  HOME.els.search.focus();
}

async function renderHome() {
  setTopbar(null);
  HOME.f = readFilters();
  const hero = h('div', {});
  const howEl = h('div', {});
  const search = h('input', { type: 'search', placeholder: 'Search challenges, skills…', 'aria-label': 'Search challenges', value: HOME.f.q, autocomplete: 'off', spellcheck: 'false' });
  search.addEventListener('input', debounce(() => { HOME.f.q = search.value.trim(); updateHome(); }, 120));
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape' && search.value) { e.stopPropagation(); search.value = ''; HOME.f.q = ''; updateHome(); } });
  const seg = (label, key, options) => h('div', { class: 'seg', role: 'group', 'aria-label': label },
    Object.entries(options).map(([v, text]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': 'false', onclick: () => { HOME.f[key] = v; updateHome(); } }, text)));
  const statusSeg = seg('Status', 'status', STATUSES);
  const diffSeg = seg('Difficulty', 'diff', { All: 'Any level', Easy: 'Easy', Medium: 'Medium', Hard: 'Hard' });
  const viewSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Layout' },
    h('button', { type: 'button', 'data-v': 'grid', 'aria-label': 'Grid view', title: 'Grid', onclick: () => { HOME.f.view = 'grid'; updateHome(); } }, icon('grid', 'sm')),
    h('button', { type: 'button', 'data-v': 'grouped', 'aria-label': 'Group by track', title: 'Group by track', onclick: () => { HOME.f.view = 'grouped'; updateHome(); } }, icon('rows', 'sm')));
  const sort = h('select', { 'aria-label': 'Sort challenges', onchange: () => { HOME.f.sort = sort.value; updateHome(); } },
    Object.entries(SORTS).map(([v, t]) => h('option', { value: v }, t)));
  const facets = h('div', { class: 'facets', style: 'display:flex;flex-direction:column;gap:10px' });
  const meta = h('div', { class: 'results-meta', role: 'status', 'aria-live': 'polite' });
  const results = h('div', {}, skeletonCards());
  HOME.els = { search, statusSeg, diffSeg, viewSeg, sort, facets, meta, results };

  view.replaceChildren(h('div', { class: 'home' },
    hero, howEl,
    h('section', { class: 'filters', 'aria-label': 'Filter challenges' },
      h('div', { class: 'filter-row' },
        h('div', { class: 'search' }, icon('search', 'sm'), search, h('kbd', {}, '/')),
        statusSeg, diffSeg, h('div', { class: 'filter-end' }, sort, viewSeg)),
      facets),
    meta, results));

  try {
    const data = await api('GET', '/challenges');
    if (!document.body.contains(results)) return;      // navigated away meanwhile
    HOME.all = data.challenges;
    hero.replaceWith(renderHero(HOME.all));
    const strip = howStrip();
    if (strip) howEl.replaceWith(strip);
    updateHome();
  } catch (e) {
    if (e.auth) return;
    HOME.all = null;
    results.replaceChildren(h('div', { class: 'empty-state' },
      h('div', { class: 'ei' }, icon('alert', 'xl')),
      h('h3', {}, "Couldn't load the challenges"),
      h('p', {}, e.message),
      h('button', { class: 'btn primary', type: 'button', onclick: () => route() }, icon('refresh', 'sm'), 'Try again')));
  }
}

// ------------------------------------------------------------------ router
const ROUTER = { current: location.hash, skipGuard: false };

async function route() {
  closeMenu();
  const m = location.hash.match(/^#\/c\/([\w-]+)/);
  try {
    if (m) {
      await WS.open(m[1]);
    } else {
      WS.teardown();
      await renderHome();
    }
  } catch (e) {
    if (e.auth) return;
    WS.teardown();
    setTopbar(null);
    view.replaceChildren(h('div', { class: 'page-error' },
      h('div', { class: 'banner err' }, icon('alert'), h('div', { class: 'grow' }, h('b', {}, "This page didn't load. "), e.message)),
      h('div', { class: 'row', style: 'display:flex;gap:8px' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => route() }, icon('refresh', 'sm'), 'Try again'),
        h('a', { class: 'btn', href: '#/' }, icon('arrow-left', 'sm'), 'All challenges'))));
  }
}

window.addEventListener('hashchange', async () => {
  if (!ME) return;
  const target = location.hash;
  const leavingWs = WS.active() && !target.startsWith(`#/c/${WS.active()}`);
  if (!ROUTER.skipGuard && leavingWs && WS.hasDirty()) {
    history.replaceState(null, '', ROUTER.current);
    const choice = await confirmDialog({
      title: 'Leave with unsaved changes?', danger: true, iconName: 'save',
      message: 'Some open files have changes that are not saved yet.',
      buttons: [{ label: 'Stay', value: null, kind: 'ghost' }, { label: 'Discard changes', value: 'discard', kind: 'danger' }, { label: 'Save and leave', value: 'save', kind: 'primary' }],
    });
    if (!choice) return;
    if (choice === 'save' && !(await WS.saveAll())) return;
    WS.discardAll();
    ROUTER.skipGuard = true;
    location.hash = target;
    return;
  }
  ROUTER.skipGuard = false;
  ROUTER.current = target;
  route();
});
window.addEventListener('beforeunload', (e) => { if (WS.hasDirty()) { e.preventDefault(); e.returnValue = ''; } });

// global keys: "/" focuses search, "?" shows shortcuts
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  if (typing || $('dialog[open]')) return;
  if (e.key === '/' && HOME.els && document.body.contains(HOME.els.search)) { e.preventDefault(); HOME.els.search.focus(); }
  if (e.key === '?' && ME) { e.preventDefault(); showShortcuts(); }
});

// ------------------------------------------------------------------ boot
async function boot() {
  try { await loadMe(); } catch (e) {
    if (!e.auth) {
      view.replaceChildren(h('div', { class: 'page-error' },
        h('div', { class: 'banner err' }, icon('alert'), h('div', { class: 'grow' }, h('b', {}, "Can't reach RepoPractise. "), e.message)),
        h('div', {}, h('button', { class: 'btn primary', type: 'button', onclick: boot }, icon('refresh', 'sm'), 'Try again'))));
    }
    return;
  }
  setSignedIn(true);
  try {
    const p = await api('GET', '/ai/providers');
    AI.providers = p.providers; AI.hintBudget = p.hint_budget; AI.levels = p.levels || AI.levels;
    AI.modes = p.modes || null; AI.defaultMode = p.default_mode || 'medium';
    AI.budgetMin = p.budget_min ?? 0; AI.budgetMax = p.budget_max ?? 30;
  } catch (e) {
    if (!e.auth) toast("The AI coach settings didn't load. The rest of the site works; reload to try again.", { kind: 'warn' });
  }
  refreshAiStatus();
  ROUTER.current = location.hash;
  route();
}
boot();
