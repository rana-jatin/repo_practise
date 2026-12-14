'use strict';
/* RepoPractise front end. Plain JS, no build step. */

let CSRF = '';
let ME = null;
const $ = (sel, root = document) => root.querySelector(sel);
const view = $('#view');

// ------------------------------------------------------------------ helpers
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

async function api(method, path, body) {
  const res = await fetch('/api' + path, {
    method,
    headers: { ...(CSRF ? { 'X-CSRF-Token': CSRF } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (res.status === 401 && !path.startsWith('/auth/')) { showAuth(); const e = new Error('Please log in.'); e.auth = true; throw e; }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function fmtTime(s) {
  const neg = s < 0; s = Math.abs(Math.floor(s));
  const m = Math.floor(s / 60), sec = s % 60;
  return `${neg ? '-' : ''}${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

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

function showDialog(...content) {
  const body = $('#dialog-body');
  body.replaceChildren(...content);
  $('#dialog').classList.remove('hidden');
}
$('#dialog-close').onclick = () => $('#dialog').classList.add('hidden');

// ------------------------------------------------------------------ AI settings
const AI = {
  providers: [],
  hintBudget: 12,
  levels: { 1: 1, 2: 2, 3: 3 },
  get settings() {
    try { return JSON.parse(localStorage.getItem(`rp.ai.${ME ? ME.username : ''}`) || '{}'); } catch { return {}; }
  },
  set settings(v) { localStorage.setItem(`rp.ai.${ME ? ME.username : ''}`, JSON.stringify(v)); },
  get keyName() { return `rp.key.${ME ? ME.username : ''}`; },
  get key() { return sessionStorage.getItem(this.keyName) || localStorage.getItem(this.keyName) || ''; },
  saveKey(key, remember) {
    sessionStorage.removeItem(this.keyName); localStorage.removeItem(this.keyName);
    if (key) (remember ? localStorage : sessionStorage).setItem(this.keyName, key);
  },
  provider(id) { return this.providers.find((p) => p.id === id); },
  ready() {
    const s = this.settings; const p = this.provider(s.provider);
    return Boolean(p && s.model && (!p.needs_key || this.key) && (!p.needs_base_url || s.base_url));
  },
};

function refreshAiStatus() {
  const pill = $('#ai-status');
  if (AI.ready()) {
    const s = AI.settings;
    pill.textContent = `AI coach: ${AI.provider(s.provider).label} · ${s.model}`;
    pill.className = 'pill ok';
  } else {
    pill.textContent = 'AI coach: not set up';
    pill.className = 'pill muted';
  }
  const coachState = $('#coach-state');
  if (coachState) renderCoachState();
}

function openSettings() {
  const s = AI.settings;
  const sel = $('#s-provider');
  sel.replaceChildren(...AI.providers.map((p) => h('option', { value: p.id }, p.label)));
  sel.value = s.provider || 'gemini';
  $('#s-key').value = AI.key;
  $('#s-key').type = 'password'; $('#s-show').textContent = 'Show';
  $('#s-remember').checked = Boolean(s.remember);
  $('#s-base').value = s.base_url || '';
  $('#s-model-manual').value = '';
  const msel = $('#s-model');
  msel.replaceChildren(h('option', { value: '' }, 'load models first, or type one'));
  if (s.model) { msel.append(h('option', { value: s.model }, s.model)); msel.value = s.model; }
  $('#s-msg').textContent = '';
  onProviderChange(false);
  $('#settings').classList.remove('hidden');
}

function onProviderChange(clearModels = true) {
  const p = AI.provider($('#s-provider').value);
  $('#s-base-wrap').classList.toggle('hidden', !(p.needs_base_url || p.id === 'ollama'));
  if (p.id === 'ollama' && !$('#s-base').value) $('#s-base').value = p.default_base_url;
  $('#s-key').placeholder = p.key_hint ? `paste your key (${p.key_hint})` : 'paste your key';
  const link = $('#s-keys-link');
  link.classList.toggle('hidden', !p.keys_url);
  link.href = p.keys_url || '#';
  if (clearModels) {
    $('#s-model').replaceChildren(h('option', { value: '' }, 'load models first, or type one'));
    $('#s-msg').textContent = '';
  }
}

async function loadModels() {
  const msg = $('#s-msg');
  const btn = $('#s-load');
  msg.textContent = 'Asking the provider for its models...';
  btn.disabled = true;
  try {
    const data = await api('POST', '/ai/models', {
      provider: $('#s-provider').value, api_key: $('#s-key').value.trim(), base_url: $('#s-base').value.trim(),
    });
    const msel = $('#s-model');
    const prev = AI.settings.model;
    msel.replaceChildren(...data.models.map((m) => h('option', { value: m.id }, m.label === m.id ? m.id : `${m.label} (${m.id})`)));
    if (prev && data.models.some((m) => m.id === prev)) msel.value = prev;
    msg.textContent = data.models.length ? `${data.models.length} models found. Your key works.` : 'The key works, but no chat models were listed. Type a model id.';
  } catch (e) {
    msg.textContent = e.message;
  } finally {
    btn.disabled = false;
  }
}

function saveSettings() {
  const p = AI.provider($('#s-provider').value);
  const model = $('#s-model-manual').value.trim() || $('#s-model').value;
  const remember = $('#s-remember').checked;
  const key = $('#s-key').value.trim();
  if (p.needs_key && !key) { $('#s-msg').textContent = 'Paste your API key.'; return; }
  if (!model) { $('#s-msg').textContent = 'Pick or type a model.'; return; }
  AI.settings = { provider: p.id, model, remember, base_url: $('#s-base').value.trim() };
  AI.saveKey(key, remember);
  $('#settings').classList.add('hidden');
  refreshAiStatus();
}

$('#open-settings').onclick = openSettings;
$('#s-provider').onchange = () => onProviderChange(true);
$('#s-load').onclick = loadModels;
$('#s-save').onclick = saveSettings;
$('#s-close').onclick = () => $('#settings').classList.add('hidden');
$('#s-show').onclick = () => {
  const k = $('#s-key');
  k.type = k.type === 'password' ? 'text' : 'password';
  $('#s-show').textContent = k.type === 'password' ? 'Show' : 'Hide';
};
$('#s-clear').onclick = () => {
  AI.saveKey('', false);
  $('#s-key').value = '';
  $('#s-msg').textContent = 'Key removed from this browser.';
  refreshAiStatus();
};

// ------------------------------------------------------------------ home
async function renderHome() {
  stopTimer();
  const data = await api('GET', '/challenges');
  const cards = data.challenges.map((c) => h('div', { class: 'card' },
    h('div', { class: 'badges' },
      h('span', { class: `badge ${c.stack}` }, c.framework),
      h('span', { class: `badge ${c.difficulty}` }, c.difficulty),
      h('span', { class: 'badge' }, `${c.time_limit_min} min`)),
    h('h3', {}, c.title),
    h('div', { class: 'small muted' }, `${c.ticket_count} bug tickets · ${c.tickets_fixed}/${c.ticket_count} fixed`
      + (c.best_score !== null && c.best_score !== undefined ? ` · best score ${c.best_score}` : '')
      + (c.solved ? ' · solved' : '') + (c.revealed ? ' · solution viewed' : '')),
    h('div', { class: 'progress' }, h('i', { style: `width:${(100 * c.tickets_fixed) / c.ticket_count}%` })),
    h('div', { class: 'row' }, h('a', { class: 'btn primary', href: `#/c/${c.id}` }, c.started ? 'Continue' : 'Open'))));
  view.replaceChildren(h('div', { class: 'home' },
    h('h1', {}, 'Practise repo-debugging rounds'),
    h('p', { class: 'muted' }, 'Each challenge is a small, realistic codebase with several planted bugs and a failing test suite, like the debugging rounds in placement drives. Fix the code, not the tests.'),
    h('div', { class: 'how' },
      h('div', {}, h('b', {}, '1. Read the tickets'), h('span', { class: 'small muted' }, 'Bug reports describe symptoms, not causes.')),
      h('div', {}, h('b', {}, '2. Run the tests'), h('span', { class: 'small muted' }, 'Read the failing assertions and the stack trace.')),
      h('div', {}, h('b', {}, '3. Fix the code'), h('span', { class: 'small muted' }, 'Edit in the built-in editor, or download the code and work locally.')),
      h('div', {}, h('b', {}, '4. Submit'), h('span', { class: 'small muted' }, 'Hidden checks catch fixes that only fit one test.'))),
    h('div', { class: 'grid' }, cards)));
}

// ------------------------------------------------------------------ challenge page
const S = { c: null, files: [], open: null, tab: 'files', timer: null, level: 1, busy: false };

function chatKey() { return `rp.chat.${ME ? ME.username : ''}.${S.c.id}`; }
function getChat() { try { return JSON.parse(sessionStorage.getItem(chatKey()) || '[]'); } catch { return []; } }
function setChat(v) { sessionStorage.setItem(chatKey(), JSON.stringify(v.slice(-30))); }

function stopTimer() { if (S.timer) clearInterval(S.timer); S.timer = null; }

async function renderChallenge(id) {
  stopTimer();
  let c = await api('GET', `/challenges/${id}`);
  if (!c.started) c = await api('POST', `/challenges/${id}/start`);
  S.c = c; S.open = null; S.tab = 'files';
  S.files = (await api('GET', `/challenges/${id}/files`)).files;

  const side = h('div', { class: 'col side' },
    h('a', { href: '#/', class: 'small' }, '← all challenges'),
    h('h2', {}, c.title),
    h('div', { class: 'badges' }, h('span', { class: `badge ${c.stack}` }, c.framework),
      h('span', { class: `badge ${c.difficulty}` }, c.difficulty)),
    h('div', { class: 'timer', id: 'timer' }, '--:--'),
    h('div', { class: 'small muted', id: 'timer-note' }, `Time limit ${c.time_limit_min} min`),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', id: 'btn-run', onclick: runTests }, 'Run tests'),
      h('button', { class: 'btn green', id: 'btn-submit', onclick: submit }, 'Submit'),
      h('button', { class: 'btn', onclick: resetChallenge }, 'Reset code'),
      h('button', { class: 'btn danger-outline', onclick: reveal }, 'Show solution')),
    h('p', { class: 'small' }, c.scenario),
    h('div', { id: 'tickets' }),
    h('h3', { class: 'small muted' }, 'RUN IT YOURSELF'),
    h('div', { class: 'small muted' }, 'Your saved code as a zip (to try it in VS Code; paste your fixes back here to grade them):'),
    h('a', { class: 'btn small', href: `/api/challenges/${encodeURIComponent(c.id)}/download`, download: `${c.id}.zip` }, 'Download my code'),
    h('div', { class: 'small muted' }, 'Setup:'),
    ...c.setup.map((s) => h('div', { class: 'cmd' }, s)),
    h('div', { class: 'small muted' }, 'Run the tests:'),
    h('div', { class: 'cmd' }, c.run_command));

  const center = h('div', { class: 'col center' },
    h('div', { class: 'tabs' },
      h('button', { id: 'tab-files', class: 'active', onclick: () => setTab('files') }, 'Code'),
      h('button', { id: 'tab-output', onclick: () => setTab('output') }, 'Test results')),
    h('div', { class: 'pane', id: 'pane-files' },
      h('div', { class: 'files', id: 'filelist' }),
      h('div', { class: 'editor-wrap', id: 'editor-wrap' }, h('div', { class: 'empty' }, 'Pick a file on the left.'))),
    h('div', { class: 'pane hidden', id: 'pane-output' }, h('div', { class: 'output', id: 'output' },
      h('div', { class: 'empty' }, 'Run the tests to see results here.'))));

  const coach = h('div', { class: 'col coachcol' }, h('div', { class: 'coach' },
    h('div', { class: 'coach-head' },
      h('h2', {}, 'Debug Coach'),
      h('div', { class: 'small muted', id: 'coach-state' }),
      h('div', { class: 'levels' },
        h('button', { 'data-level': 1, class: 'active', title: 'Where to start looking (1 point)', onclick: () => setLevel(1) }, 'Nudge · 1'),
        h('button', { 'data-level': 2, title: 'Which file and function (2 points)', onclick: () => setLevel(2) }, 'Locate · 2'),
        h('button', { 'data-level': 3, title: 'The concept behind the bug (3 points)', onclick: () => setLevel(3) }, 'Explain · 3')),
      h('div', { class: 'meter' }, h('i', { id: 'meter' })),
      h('div', { class: 'small muted', id: 'budget' }),
      h('label', { class: 'check small' }, h('input', { type: 'checkbox', id: 'share-file', checked: true }),
        'Let the coach see the file I have open')),
    h('div', { class: 'chat', id: 'chat' }),
    h('div', { class: 'coach-input' },
      h('textarea', { id: 'q', placeholder: 'Ask for a hint, e.g. "Where should I start on SC-101?"' }),
      h('div', { class: 'row', style: 'margin-top:6px' },
        h('span', { class: 'typing hidden', id: 'typing' }, 'Coach is thinking...'),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn primary', id: 'ask', onclick: ask }, 'Ask')))));

  view.replaceChildren(h('div', { class: 'workspace' }, side, center, coach));
  $('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) ask(); });
  renderTickets(c.last_run ? c.last_run.tickets : null);
  renderFiles();
  renderCoachState();
  renderChat();
  if (c.last_run) renderRun(c.last_run);
  startTimer();
}

function startTimer() {
  const tick = () => {
    const el = $('#timer'); if (!el || !S.c) return stopTimer();
    const limit = S.c.time_limit_min * 60;
    const elapsed = Math.floor(Date.now() / 1000) - (S.c.started_at || Math.floor(Date.now() / 1000));
    const left = limit - elapsed;
    el.textContent = fmtTime(left);
    el.classList.toggle('over', left < 0);
    $('#timer-note').textContent = left < 0 ? 'Over time. Keep going; the score counts the overrun.' : `Time limit ${S.c.time_limit_min} min · time left`;
  };
  tick();
  S.timer = setInterval(tick, 1000);
}

function renderTickets(statuses) {
  const fixed = Object.fromEntries((statuses || []).map((t) => [t.id, t.fixed]));
  $('#tickets').replaceChildren(...S.c.tickets.map((t) => h('div', { class: `ticket ${fixed[t.id] ? 'fixed' : ''}` },
    h('div', { class: 't-head' }, h('span', {}, t.id), h('span', { class: `chip sev-${t.severity}` }, t.severity),
      h('span', { class: 'spacer' }), h('span', { class: `chip ${fixed[t.id] ? 'fixed' : ''}` },
        statuses ? (fixed[t.id] ? 'tests pass' : 'open') : 'not run')),
    h('div', {}, t.title),
    h('div', { class: 't-body' }, t.body))));
}

function renderFiles() {
  const list = $('#filelist');
  const kids = [];
  let lastDir = null;
  for (const f of S.files) {
    const dir = f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '';
    if (dir !== lastDir) { kids.push(h('div', { class: 'dir' }, dir || '/')); lastDir = dir; }
    kids.push(h('div', { class: `f ${S.open && S.open.path === f ? 'active' : ''}`, title: f, onclick: () => openFile(f) },
      f.slice(f.lastIndexOf('/') + 1)));
  }
  list.replaceChildren(...kids);
}

async function openFile(path) {
  if (S.open && S.open.dirty && !confirm('Discard unsaved changes in ' + S.open.path + '?')) return;
  const data = await api('GET', `/challenges/${S.c.id}/file?path=${encodeURIComponent(path)}`);
  S.open = { path, content: data.content, original: data.content, protected: data.protected, dirty: false };
  renderFiles();
  renderEditor();
}

function renderEditor() {
  const o = S.open;
  const ta = h('textarea', { spellcheck: 'false', wrap: 'off', id: 'code' });
  ta.value = o.content;
  const gutter = h('div', { class: 'gutter', id: 'gutter' });
  const status = h('span', { class: 'small muted', id: 'save-state' }, 'saved');
  const numberLines = () => {
    const n = ta.value.split('\n').length;
    gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
  };
  ta.addEventListener('input', () => {
    o.content = ta.value; o.dirty = o.content !== o.original;
    status.textContent = o.dirty ? 'unsaved (Ctrl+S)' : 'saved';
    numberLines();
  });
  ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = ta.selectionStart, en = ta.selectionEnd;
      const indent = o.path.endsWith('.py') ? '    ' : '  ';
      ta.setRangeText(indent, s, en, 'end');
      ta.dispatchEvent(new Event('input'));
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(); }
  });
  numberLines();
  $('#editor-wrap').replaceChildren(
    h('div', { class: 'editor-bar' }, h('b', { class: 'mono' }, o.path), status, h('span', { class: 'spacer' }),
      h('button', { class: 'btn small', onclick: saveFile }, 'Save')),
    o.protected ? h('div', { class: 'warn', style: 'margin:6px 10px' }, 'This is a test file. You can read it, but fix the source code instead. Test files are restored to the original when you submit.') : null,
    h('div', { class: 'editor' }, gutter, ta));
}

async function saveFile() {
  if (!S.open) return;
  try {
    await api('PUT', `/challenges/${S.c.id}/file`, { path: S.open.path, content: S.open.content });
    S.open.original = S.open.content; S.open.dirty = false;
    const st = $('#save-state'); if (st) st.textContent = 'saved';
  } catch (e) { if (!e.auth) alert(e.message); }
}

function setTab(tab) {
  S.tab = tab;
  $('#tab-files').classList.toggle('active', tab === 'files');
  $('#tab-output').classList.toggle('active', tab === 'output');
  $('#pane-files').classList.toggle('hidden', tab !== 'files');
  $('#pane-output').classList.toggle('hidden', tab !== 'output');
}

async function withBusy(btnId, label, fn) {
  if (S.busy) return;
  S.busy = true;
  const btn = $(btnId); const old = btn.textContent;
  btn.textContent = label; btn.disabled = true;
  try { await fn(); } catch (e) { if (!e.auth) alert(e.message); } finally {
    S.busy = false; btn.textContent = old; btn.disabled = false;
  }
}

async function runTests() {
  if (S.open && S.open.dirty) await saveFile();
  await withBusy('#btn-run', 'Running...', async () => {
    const r = await api('POST', `/challenges/${S.c.id}/run`);
    S.c.last_run = r;
    renderRun(r);
    renderTickets(r.tickets);
    setTab('output');
  });
}

function renderRun(r) {
  const fixed = (r.tickets || []).filter((t) => t.fixed).length;
  const box = $('#output');
  box.replaceChildren(
    h('div', { class: 'summary' },
      h('b', {}, `${r.passed}/${r.total} tests passing`),
      h('span', { class: 'muted small' }, `${fixed}/${S.c.tickets.length} tickets fixed · ${r.duration_s}s`)),
    r.error ? h('div', { class: 'err' }, r.error) : null,
    r.tests_changed && r.tests_changed.length ? h('div', { class: 'warn' },
      `You changed test files (${r.tests_changed.join(', ')}). They will be restored when you submit.`) : null,
    r.total && r.passed === r.total ? h('div', { class: 'okbox' }, 'All visible tests pass. Submit to run the hidden checks and get a score.') : null,
    h('ul', { class: 'tests' }, ...[...r.tests].sort((a, b) => (a.status === 'failed' ? -1 : 0) - (b.status === 'failed' ? -1 : 0))
      .map((t) => h('li', { class: t.status }, t.name))),
    h('details', { open: r.passed !== r.total }, h('summary', {}, 'Full output'), h('pre', {}, r.output || '(no output)')));
}

async function submit() {
  if (S.open && S.open.dirty) await saveFile();
  await withBusy('#btn-submit', 'Grading...', async () => {
    const g = await api('POST', `/challenges/${S.c.id}/submit`);
    renderTickets(g.tickets);
    const mins = Math.round(g.elapsed_s / 60);
    showDialog(
      h('h2', {}, g.solved ? 'Solved' : 'Not solved yet'),
      h('div', { class: g.solved ? 'okbox' : 'warn' }, g.verdict),
      h('div', { class: 'row' }, h('div', { class: 'score' }, String(g.score)), h('div', { class: 'muted' }, '/ 100')),
      h('div', { class: 'small muted' },
        `Correctness ${g.breakdown.correctness}/70 · Time ${g.breakdown.time}/15 (${mins} of ${Math.round(g.time_limit_s / 60)} min) · Independence ${g.breakdown.independence}/15 (${g.hint_points_used} hint points used)`),
      g.revealed ? h('div', { class: 'warn' }, 'You viewed the solution for this challenge, so this score is not counted as your best.') : null,
      g.tests_restored.length ? h('div', { class: 'warn' }, `Test files you changed were restored before grading: ${g.tests_restored.join(', ')}`) : null,
      h('p', {}, `Visible tests: ${g.visible.passed}/${g.visible.total} · Hidden checks: ${g.hidden.passed}/${g.hidden.total}`),
      g.visible.failing.length ? h('div', {}, h('b', {}, 'Failing visible tests'), h('ul', { class: 'tests' }, ...g.visible.failing.map((n) => h('li', { class: 'failed' }, n)))) : null,
      g.hidden.failing.length ? h('div', {}, h('b', {}, 'Failing hidden checks'), h('ul', { class: 'tests' }, ...g.hidden.failing.map((n) => h('li', { class: 'failed' }, n)))) : null);
  });
}

async function resetChallenge() {
  if (!confirm('Put every file back to the original buggy version? Your edits will be lost.')) return;
  const restart = confirm('Start a fresh attempt too? This restarts the timer and gives back your hint points. (OK = fresh attempt, Cancel = keep the current timer and hints)');
  await api('POST', `/challenges/${S.c.id}/reset`, { restart_timer: restart });
  sessionStorage.removeItem(chatKey());
  renderChallenge(S.c.id);
}

async function reveal() {
  if (!confirm('Show the full solution? Try the hint levels first. Your best score will not count after this.')) return;
  const r = await api('POST', `/challenges/${S.c.id}/reveal`, { confirm: true });
  const diff = h('div', { class: 'diff' }, ...r.patch.split('\n').map((l) => h('div', {
    class: l.startsWith('+') && !l.startsWith('+++') ? 'add' : l.startsWith('-') && !l.startsWith('---') ? 'del' : l.startsWith('@@') ? 'hunk' : '',
  }, l || ' ')));
  showDialog(h('h2', {}, 'Solution'),
    h('div', { class: 'notes' }, ...r.notes.map((n) => h('div', { class: 'n' },
      h('b', {}, `${n.ticket}: ${n.title}`),
      h('div', { class: 'small' }, h('b', {}, 'Where: '), n.where || ''),
      h('div', { class: 'small' }, h('b', {}, 'Cause: '), n.cause || ''),
      h('div', { class: 'small' }, h('b', {}, 'Fix: '), n.fix || ''),
      h('div', { class: 'small muted' }, h('b', {}, 'Remember: '), n.lesson || '')))),
    h('h3', {}, 'Diff'), diff);
}

// ------------------------------------------------------------------ coach
function setLevel(n) {
  S.level = n;
  document.querySelectorAll('.levels button').forEach((b) => b.classList.toggle('active', Number(b.dataset.level) === n));
}

function renderCoachState() {
  const st = $('#coach-state');
  if (!st) return;
  if (AI.ready()) {
    const s = AI.settings;
    st.replaceChildren(`${AI.provider(s.provider).label} · ${s.model} `, h('a', { href: '#', onclick: (e) => { e.preventDefault(); openSettings(); } }, 'change'));
  } else {
    st.replaceChildren('Add your API key to use the coach. ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); openSettings(); } }, 'Set up'));
  }
  const used = S.c ? S.c.hint_points_used : 0;
  const budget = S.c ? S.c.hint_budget : AI.hintBudget;
  $('#meter').style.width = `${Math.min(100, (100 * used) / budget)}%`;
  $('#budget').textContent = `${used}/${budget} hint points used. Nudge costs 1, Locate 2, Explain 3. Hints lower your score a little.`;
}

function renderChat() {
  const box = $('#chat');
  const msgs = getChat();
  if (!msgs.length) {
    box.replaceChildren(h('div', { class: 'msg system' },
      'The coach gives hints, never the fix. Start with a Nudge. Run the tests first so it can see what fails.'));
    return;
  }
  box.replaceChildren(...msgs.map((m) => {
    const el = h('div', { class: `msg ${m.role}` });
    if (m.role === 'assistant') el.innerHTML = renderMarkdown(m.content); // escaped inside renderMarkdown
    else el.textContent = m.content;
    return el;
  }));
  box.scrollTop = box.scrollHeight;
}

async function ask() {
  const q = $('#q').value.trim();
  if (!q) return;
  if (!AI.ready()) { openSettings(); return; }
  const s = AI.settings;
  const history = getChat().filter((m) => m.role !== 'system');
  const msgs = getChat();
  msgs.push({ role: 'user', content: `[${['', 'Nudge', 'Locate', 'Explain'][S.level]}] ${q}` });
  setChat(msgs); renderChat();
  $('#q').value = '';
  $('#typing').classList.remove('hidden'); $('#ask').disabled = true;
  try {
    const r = await api('POST', '/ai/chat', {
      provider: s.provider, model: s.model, base_url: s.base_url, api_key: AI.key,
      challenge_id: S.c.id, level: S.level, question: q, history,
      share_file: $('#share-file').checked, open_path: S.open ? S.open.path : null,
    });
    msgs.push({ role: 'assistant', content: r.reply });
    S.c.hint_points_used = r.hint_points_used;
  } catch (e) {
    msgs.push({ role: 'system', content: e.message });
  } finally {
    setChat(msgs); renderChat(); renderCoachState();
    $('#typing').classList.add('hidden'); $('#ask').disabled = false;
  }
}

// ------------------------------------------------------------------ router
async function route() {
  const m = location.hash.match(/^#\/c\/([\w-]+)/);
  try {
    if (m) await renderChallenge(m[1]);
    else await renderHome();
  } catch (e) {
    if (e.auth) return;
    view.replaceChildren(h('div', { class: 'home' }, h('div', { class: 'err' }, e.message), h('a', { href: '#/' }, 'Back to all challenges')));
  }
}
window.addEventListener('hashchange', () => {
  if (S.open && S.open.dirty && !confirm('You have unsaved changes. Leave anyway?')) return;
  route();
});
window.addEventListener('beforeunload', (e) => { if (S.open && S.open.dirty) { e.preventDefault(); e.returnValue = ''; } });

// ------------------------------------------------------------------ accounts
function setSignedIn(on) {
  for (const id of ['#ai-status', '#open-settings', '#open-account', '#logout']) $(id).classList.toggle('hidden', !on);
  $('#open-account').textContent = on && ME ? ME.username : '';
}

async function showAuth(mode = 'login') {
  stopTimer();
  ME = null; CSRF = ''; setSignedIn(false);
  let cfg = { signup_open: true, invite_required: false };
  try { cfg = await api('GET', '/config'); } catch { /* keep defaults */ }
  if (!cfg.signup_open) mode = 'login';
  const msg = h('div', { class: 'err hidden', id: 'auth-msg' });
  const user = h('input', { id: 'a-user', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: 24 });
  const pass = h('input', { id: 'a-pass', type: 'password', autocomplete: mode === 'login' ? 'current-password' : 'new-password', maxlength: 200 });
  const invite = h('input', { id: 'a-invite', autocomplete: 'off' });
  const submit = h('button', { class: 'btn primary', type: 'submit' }, mode === 'login' ? 'Log in' : 'Create account');
  const form = h('form', { class: 'auth-card', onsubmit: async (e) => {
    e.preventDefault();
    msg.classList.add('hidden'); submit.disabled = true;
    try {
      const body = { username: user.value, password: pass.value };
      if (mode === 'signup') body.invite_code = invite.value;
      await api('POST', mode === 'login' ? '/auth/login' : '/auth/signup', body);
      await boot();
    } catch (err) {
      msg.textContent = err.message; msg.classList.remove('hidden');
    } finally { submit.disabled = false; }
  } },
    h('h1', {}, mode === 'login' ? 'Log in' : 'Create your account'),
    h('p', { class: 'muted small' }, 'Practise the repo-debugging round from placement drives: real codebases, planted bugs, failing tests, a timer, and an AI coach that only gives hints.'),
    h('label', {}, mode === 'signup' ? 'Username (3 to 24 lowercase letters, digits or _)' : 'Username', user),
    h('label', {}, mode === 'signup' ? 'Password (at least 8 characters)' : 'Password', pass),
    mode === 'signup' && cfg.invite_required ? h('label', {}, 'Invite code (ask whoever runs this site)', invite) : null,
    msg,
    h('div', { class: 'row' }, submit),
    cfg.signup_open ? h('p', { class: 'small muted' }, mode === 'login' ? 'New here? ' : 'Have an account? ',
      h('a', { href: '#', onclick: (e) => { e.preventDefault(); showAuth(mode === 'login' ? 'signup' : 'login'); } },
        mode === 'login' ? 'Create an account' : 'Log in')) : null,
    mode === 'login' ? h('p', { class: 'small muted' }, 'Forgot your password? Ask whoever runs this site to reset it.') : null);
  view.replaceChildren(h('div', { class: 'auth' }, form));
  user.focus();
}

async function logout() {
  if (S.open && S.open.dirty && !confirm('You have unsaved changes. Log out anyway?')) return;
  if (ME) sessionStorage.removeItem(AI.keyName);
  try { await api('POST', '/auth/logout', {}); } catch { /* already logged out */ }
  showAuth('login');
}

function openAccount() {
  const cur = h('input', { type: 'password', autocomplete: 'current-password' });
  const nw = h('input', { type: 'password', autocomplete: 'new-password' });
  const delPw = h('input', { type: 'password', autocomplete: 'current-password' });
  const out = h('div', { class: 'small muted' });
  showDialog(
    h('h2', {}, `Account: ${ME.username}`),
    h('h3', {}, 'Change password'),
    h('label', {}, 'Current password', cur),
    h('label', {}, 'New password (at least 8 characters)', nw),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: async () => {
      try {
        await api('POST', '/account/password', { current: cur.value, new: nw.value });
        out.textContent = 'Password changed. Other devices were logged out.';
        cur.value = ''; nw.value = '';
        await loadMe();
      } catch (e) { out.textContent = e.message; }
    } }, 'Change password')),
    h('h3', {}, 'Delete account'),
    h('p', { class: 'small muted' }, 'Deletes your account, your progress and your saved code from this server. This cannot be undone.'),
    h('label', {}, 'Password', delPw),
    h('div', { class: 'row' }, h('button', { class: 'btn danger-outline', onclick: async () => {
      if (!confirm('Delete your account and all your work for good?')) return;
      try {
        await api('POST', '/account/delete', { password: delPw.value });
        AI.saveKey('', false);
        $('#dialog').classList.add('hidden');
        showAuth('signup');
      } catch (e) { out.textContent = e.message; }
    } }, 'Delete my account')),
    out);
}

async function loadMe() {
  const me = await api('GET', '/me');
  ME = me; CSRF = me.csrf;
}

async function boot() {
  try { await loadMe(); } catch { return; }   // showAuth already ran on 401
  setSignedIn(true);
  try {
    const p = await api('GET', '/ai/providers');
    AI.providers = p.providers; AI.hintBudget = p.hint_budget; AI.levels = p.levels;
  } catch (e) { /* shown by route */ }
  refreshAiStatus();
  route();
}

$('#logout').onclick = logout;
$('#open-account').onclick = openAccount;
boot();
