'use strict';
/* RepoPractise workspace: the IDE-like challenge screen (tickets, file tree, editor, test panel, Debug Coach). */

const WS = (() => {
  const LH = 20;                         // editor line height in px (matches --ed-line)
  const PLAIN_CHARS = 400000;            // above this, no syntax highlighting
  const PLAIN_LINES = 8000;
  const FALLBACK_LEVELS = [
    { n: 1, name: 'Nudge', desc: 'Where to start looking. Does not name the buggy function.' },
    { n: 2, name: 'Locate', desc: 'Which file and function or line area to look at.' },
    { n: 3, name: 'Explain', desc: 'The language or framework concept behind the bug.' },
  ];
  const modeInfo = (id) => (AI.modes || []).find((m) => m.id === id) || null;
  const levelsFor = (mode) => { const m = modeInfo(mode); return m ? m.levels : FALLBACK_LEVELS; };
  const lv = (n) => S.levels.find((l) => l.n === n) || S.levels[0];
  const DEFAULT_LAYOUT = { left: 300, right: 370, panel: 260, panelOpen: true, coach: true, side: true };
  const mqDrawer = window.matchMedia('(max-width: 1199px)');
  const mqMobile = window.matchMedia('(max-width: 759px)');

  let S = null;              // state of the open challenge
  let layout = { ...DEFAULT_LAYOUT, ...(store.get('rp.layout', {}) || {}) };
  let unbind = [];

  const user = () => (ME ? ME.username : '');
  const saveLayout = () => store.set('rp.layout', layout);
  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); unbind.push(() => target.removeEventListener(type, fn, opts)); };

  // ================================================================ lifecycle
  function active() { return S ? S.c.id : null; }
  function hasDirty() { return Boolean(S && S.tabs.some((t) => t.dirty)); }
  function discardAll() { if (S) for (const t of S.tabs) { t.content = t.original; t.dirty = false; } }

  function teardown() {
    if (!S) return;
    clearInterval(S.timer);
    for (const f of unbind) f();
    unbind = [];
    S = null;
    closeMenu();
    setTopbar(null);
  }

  async function open(id, { force = false } = {}) {
    if (!force && S && S.c.id === id && document.body.contains(S.els.root)) return;
    teardown();
    setTopbar(h('div', { class: 'wsbar' }, h('a', { class: 'icon-btn back', href: '#/', 'aria-label': 'All challenges' }, icon('arrow-left')), h('span', { class: 'spin' }), h('span', { class: 'muted small' }, 'Opening workspace…')));
    view.replaceChildren(h('div', { class: 'panel-empty', style: 'height:calc(100dvh - var(--topbar-h))' }, h('span', { class: 'spin' }), 'Preparing your workspace…'));
    let c = await api('GET', `/challenges/${id}`);
    if (!c.started) {
      const choice = await attemptSetup(c);
      if (location.hash.indexOf(`#/c/${id}`) !== 0) return;
      if (!choice) { location.hash = '#/'; return; }
      c = await api('POST', `/challenges/${id}/start`, choice);
    }
    const files = (await api('GET', `/challenges/${id}/files`)).files;
    if (location.hash.indexOf(`#/c/${id}`) !== 0) return;       // navigated away while loading
    const saved = store.get(`rp.tabs.${user()}.${id}`, null);
    S = {
      c, files, tabs: [], active: null,
      prot: new Map(), modified: new Set(store.get(`rp.mod.${user()}.${id}`, [], sessionStorage) || []),
      sideTab: saved && saved.paths && saved.paths.length ? 'files' : 'tickets',
      panelTab: 'results', failingOnly: false, outputMark: null,
      openDirs: initialOpenDirs(files), filter: '',
      level: 1, levels: levelsFor(c.coach_mode), busy: null, chatBusy: false, timer: null, warnedOver: false,
      tickets: (c.last_run && c.last_run.tickets) || null,
      collapsedTickets: new Set(),
      mtab: 'code', drawer: false, els: {},
    };
    build();
    if (saved && Array.isArray(saved.paths)) {
      const paths = saved.paths.filter((p) => files.includes(p)).slice(0, 12);
      for (const p of paths) {
        try { await loadTab(p); } catch (e) { if (e.auth) return; }
        if (!S) return;
      }
      if (S.tabs.length) showTab(S.tabs.find((t) => t.path === saved.active) ? saved.active : S.tabs[0].path, { focus: false });
    }
    if (!S.tabs.length) renderEditor();
    if (mqMobile.matches) setMTab(S.tabs.length ? 'code' : 'tickets');
  }

  function initialOpenDirs(files) {
    const dirs = new Set();
    for (const f of files) {
      const parts = f.split('/');
      for (let i = 1; i < parts.length; i++) {
        const d = parts.slice(0, i).join('/');
        if (files.length <= 40 || i === 1) dirs.add(d);
      }
    }
    return dirs;
  }

  // ================================================================ layout skeleton
  function build() {
    const c = S.c;
    const E = S.els;

    // ---- top bar
    E.ticketBtn = h('button', { class: 'tprog', type: 'button', title: 'Show the tickets', onclick: () => { setSideTab('tickets'); if (mqMobile.matches) setMTab('tickets'); else if (!layout.side) toggleSide(true); } });
    E.timer = h('div', { class: 'timer', role: 'timer', 'aria-live': 'off' });
    E.runBtn = h('button', { class: 'btn primary run-btn', type: 'button', onclick: runTests, title: `Run the tests (${MOD}+Enter)` }, icon('play', 'sm'), h('span', { class: 'lbl' }, 'Run tests'), h('span', { class: 'kbd-hint lbl-wide' }, `${MOD}↵`));
    E.submitBtn = h('button', { class: 'btn success submit-btn', type: 'button', onclick: submit, title: 'Grade with visible tests and hidden checks' }, icon('submit', 'sm'), h('span', { class: 'lbl' }, 'Submit'));
    E.moreBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'More actions', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: 'More' }, icon('more'));
    E.moreBtn.onclick = () => toggleMenu(E.moreBtn, [
      { label: 'Reset code…', icon: 'reset', onSelect: resetChallenge },
      { label: 'Download my code', icon: 'download', onSelect: downloadCode },
      { label: 'Run it locally…', icon: 'terminal', onSelect: runLocally },
      'sep',
      { label: 'Show solution…', icon: 'eye', danger: true, onSelect: reveal },
      'sep',
      { label: 'AI coach settings', icon: 'sparkles', onSelect: openSettings },
      { label: 'Keyboard shortcuts', icon: 'keyboard', kbd: '?', onSelect: showShortcuts },
    ]);
    E.sideBtn = h('button', { class: 'icon-btn side-toggle', type: 'button', 'aria-label': 'Toggle sidebar', title: `Sidebar (${MOD}+B)`, onclick: () => toggleSide() }, icon('panel-left'));
    E.coachBtn = h('button', { class: 'btn ghost coach-toggle', type: 'button', 'aria-label': 'Toggle Debug Coach', title: `Debug Coach (${MOD}+I)`, onclick: () => toggleCoach() }, icon('sparkles', 'sm'), h('span', { class: 'lbl-wide' }, 'Coach'));
    const lm = langMeta(c.language);
    const langBadge = h('span', { class: 'badge lang' }, c.language);
    langBadge.style.setProperty('--lang', lm.color);
    E.statusBadge = h('span', {});
    setTopbar(h('div', { class: 'wsbar' },
      h('a', { class: 'icon-btn back', href: '#/', 'aria-label': 'All challenges', title: 'All challenges' }, icon('arrow-left')),
      E.sideBtn,
      h('div', { class: 'ttl' }, h('b', { title: c.title }, c.title),
        h('div', { class: 'sub' }, langBadge, h('span', { class: `badge ${String(c.difficulty).toLowerCase()}` }, c.difficulty), h('span', { class: 'faint tiny' }, c.framework), E.statusBadge)),
      E.ticketBtn, E.timer,
      h('div', { class: 'acts' }, E.runBtn, E.submitBtn, E.moreBtn, h('span', { class: 'sep' }), E.coachBtn)));

    // ---- left sidebar
    E.tabTickets = h('button', { class: 'ptab', role: 'tab', type: 'button', onclick: () => setSideTab('tickets') }, icon('bug', 'sm'), 'Tickets', h('span', { class: 'count' }));
    E.tabFiles = h('button', { class: 'ptab', role: 'tab', type: 'button', onclick: () => setSideTab('files') }, icon('files', 'sm'), 'Files', h('span', { class: 'count' }, String(S.files.length)));
    E.ticketsPane = h('div', { class: 'pane-body', role: 'tabpanel', 'aria-label': 'Tickets' });
    E.treeFilter = h('input', { type: 'search', placeholder: 'Filter files', 'aria-label': 'Filter files', autocomplete: 'off', spellcheck: 'false' });
    E.treeFilter.addEventListener('input', () => { S.filter = E.treeFilter.value.trim().toLowerCase(); renderTree(); });
    E.tree = h('nav', { class: 'tree', 'aria-label': 'Files' });
    E.filesPane = h('div', { class: 'pane-body', role: 'tabpanel', 'aria-label': 'Files' },
      h('div', { class: 'tree-filter' }, E.treeFilter), E.tree,
      h('div', { class: 'tree-legend' }, h('span', {}, icon('lock', 'sm'), 'test file'), h('span', {}, h('i', { class: 'mod' }), 'changed this session')));
    E.left = h('aside', { class: 'ws-left', 'aria-label': 'Tickets and files' },
      h('div', { class: 'pane-tabs', role: 'tablist' }, E.tabTickets, E.tabFiles), E.ticketsPane, E.filesPane);

    // ---- editor
    E.edTabs = h('div', { class: 'ed-tabs', role: 'tablist', 'aria-label': 'Open files' });
    E.crumbs = h('div', { class: 'ed-crumbs' });
    E.edWarn = h('div', { class: 'banner warn ed-warn hidden' }, icon('lock', 'sm'), h('div', { class: 'grow' }, h('b', {}, 'This is a test file. '), 'Read it to understand what is expected, but fix the source code instead. Test files are restored to the original when you submit.'));
    E.gutterPre = h('pre', { 'aria-hidden': 'true' });
    E.curnum = h('div', { class: 'curnum', 'aria-hidden': 'true' });
    E.hl = h('pre', { class: 'ed-hl', 'aria-hidden': 'true' });
    E.curline = h('div', { class: 'ed-curline', 'aria-hidden': 'true' });
    E.ta = h('textarea', { class: 'ed-ta', spellcheck: 'false', wrap: 'off', autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'Code editor', 'aria-multiline': 'true' });
    E.ed = h('div', { class: 'ed' },
      h('div', { class: 'ed-gutter' }, E.gutterPre, E.curnum),
      h('div', { class: 'ed-main' }, E.curline, E.hl, E.ta));
    E.edStatus = h('div', { class: 'ed-status' });
    E.edEmpty = h('div', { class: 'ed-empty' });
    E.edArea = h('div', { class: 'ed-area' }, E.crumbs, E.edWarn, E.ed, E.edStatus, E.edEmpty);
    bindEditor();

    // ---- bottom panel
    E.ptResults = h('button', { class: 'ptab', role: 'tab', type: 'button', onclick: () => setPanelTab('results') }, icon('flask', 'sm'), 'Test results', h('span', { class: 'count hidden' }));
    E.ptOutput = h('button', { class: 'ptab', role: 'tab', type: 'button', onclick: () => setPanelTab('output') }, icon('terminal', 'sm'), 'Output');
    E.runState = h('span', { class: 'run-state' });
    E.failOnly = h('input', { type: 'checkbox', onchange: () => { S.failingOnly = E.failOnly.checked; renderResults(); } });
    E.failOnlyLabel = h('label', {}, E.failOnly, 'Failing only');
    E.panelToggle = h('button', { class: 'icon-btn sm panel-collapse', type: 'button', onclick: () => togglePanel() });
    E.panelLoading = h('div', { class: 'panel-loading hidden' });
    E.results = h('div', { class: 'panel-body', role: 'tabpanel', 'aria-label': 'Test results' });
    E.output = h('div', { class: 'panel-body', role: 'tabpanel', 'aria-label': 'Raw output' });
    E.panel = h('section', { class: 'panel', 'aria-label': 'Test results panel' },
      h('div', { class: 'panel-head' },
        h('div', { class: 'pane-tabs', role: 'tablist', style: 'border:0;padding:0;height:auto' }, E.ptResults, E.ptOutput),
        E.runState,
        h('div', { class: 'panel-tools' }, E.failOnlyLabel),
        E.panelToggle),
      E.panelLoading, E.results, E.output);
    E.rzBottom = h('div', { class: 'rz h rz-bottom', role: 'separator', 'aria-orientation': 'horizontal', 'aria-label': 'Resize the results panel', tabindex: '0' });
    E.center = h('section', { class: 'ws-center', 'aria-label': 'Editor' }, E.edTabs, E.edArea, E.rzBottom, E.panel);

    // ---- coach
    buildCoach();

    // ---- grid
    E.rzLeft = h('div', { class: 'rz rz-left', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Resize the sidebar', tabindex: '0' });
    E.rzRight = h('div', { class: 'rz rz-right', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Resize the coach panel', tabindex: '0' });
    E.mtabs = h('nav', { class: 'm-tabs', role: 'tablist', 'aria-label': 'Workspace sections' },
      [['tickets', 'bug', 'Tickets'], ['code', 'code', 'Code'], ['results', 'flask', 'Results'], ['coach', 'sparkles', 'Coach']].map(([k, ic, label]) => h('button', {
        type: 'button', role: 'tab', 'data-k': k, onclick: () => setMTab(k),
      }, icon(ic), label, h('span', { class: 'badge-dot hidden' }))));
    E.root = h('div', { class: 'ws', 'data-mtab': S.mtab }, E.left, E.rzLeft, E.center, E.rzRight, E.coach, E.mtabs);
    E.backdrop = h('div', { class: 'drawer-backdrop', onclick: () => setDrawer(false) });
    view.replaceChildren(E.root, E.backdrop);

    applyLayout();
    makeResizer(E.rzLeft, { axis: 'x', min: 200, max: () => Math.min(560, window.innerWidth * 0.4), get: () => layout.left, set: (v) => { layout.left = v; applyLayout(); }, onEnd: saveLayout });
    makeResizer(E.rzRight, { axis: 'x', invert: true, min: 300, max: () => Math.min(640, window.innerWidth * 0.45), get: () => layout.right, set: (v) => { layout.right = v; applyLayout(); }, onEnd: saveLayout });
    makeResizer(E.rzBottom, {
      axis: 'y', invert: true, min: 110, max: () => Math.max(160, E.center.clientHeight - 150),
      get: () => (layout.panelOpen ? layout.panel : 38),
      set: (v) => { layout.panel = v; layout.panelOpen = true; applyLayout(); }, onEnd: saveLayout,
    });

    // ---- global listeners for this screen
    on(document, 'keydown', onKey);
    on(document, 'selectionchange', () => { if (document.activeElement === E.ta) updateCursor(); });
    on(mqDrawer, 'change', () => { setDrawer(false); applyLayout(); });
    on(mqMobile, 'change', () => applyLayout());

    setSideTab(S.sideTab);
    renderTickets();
    renderTree();
    renderTabs();
    setPanelTab('results');
    renderResults();
    renderRunState();
    renderOutput();
    updateProgress();
    updateStatusBadge();
    renderCoachState();
    renderShare();
    renderChat();
    startTimer();
  }

  function applyLayout() {
    if (!S) return;
    const { root, panel, panelToggle, coachBtn, sideBtn } = S.els;
    root.style.setProperty('--left-w', `${layout.left}px`);
    root.style.setProperty('--right-w', `${layout.right}px`);
    root.style.setProperty('--panel-h', `${layout.panel}px`);
    root.classList.toggle('side-off', !layout.side);
    root.classList.toggle('coach-off', !layout.coach);
    panel.classList.toggle('collapsed', !layout.panelOpen);
    panelToggle.replaceChildren(icon(layout.panelOpen ? 'chevrons-down' : 'chevrons-up', 'sm'));
    panelToggle.setAttribute('aria-label', layout.panelOpen ? 'Collapse the results panel' : 'Expand the results panel');
    panelToggle.title = `${layout.panelOpen ? 'Collapse' : 'Expand'} (${MOD}+J)`;
    const coachShown = mqDrawer.matches ? S.drawer : layout.coach;
    coachBtn.setAttribute('aria-pressed', String(coachShown));
    coachBtn.classList.toggle('secondary', coachShown);
    sideBtn.setAttribute('aria-pressed', String(layout.side));
    root.classList.toggle('drawer-open', S.drawer && mqDrawer.matches && !mqMobile.matches);
  }

  function toggleSide(force) { layout.side = force === undefined ? !layout.side : force; saveLayout(); applyLayout(); }
  function togglePanel(force) { layout.panelOpen = force === undefined ? !layout.panelOpen : force; saveLayout(); applyLayout(); }
  function setDrawer(v) { if (!S) return; S.drawer = v; applyLayout(); if (v) setTimeout(() => S && S.els.q.focus(), 60); }
  function toggleCoach() {
    if (mqMobile.matches) { setMTab(S.mtab === 'coach' ? 'code' : 'coach'); return; }
    if (mqDrawer.matches) { setDrawer(!S.drawer); return; }
    layout.coach = !layout.coach; saveLayout(); applyLayout();
    if (layout.coach) S.els.q.focus();
  }
  function setMTab(k) {
    S.mtab = k;
    S.els.root.dataset.mtab = k;
    for (const b of $$('button', S.els.mtabs)) b.setAttribute('aria-selected', String(b.dataset.k === k));
    if (k === 'code' && S.active) refreshEditorGeometry();
  }
  function setSideTab(t) {
    S.sideTab = t;
    S.els.tabTickets.setAttribute('aria-selected', String(t === 'tickets'));
    S.els.tabFiles.setAttribute('aria-selected', String(t === 'files'));
    S.els.ticketsPane.classList.toggle('hidden', t !== 'tickets');
    S.els.filesPane.classList.toggle('hidden', t !== 'files');
  }
  function setPanelTab(t) {
    S.panelTab = t;
    S.els.ptResults.setAttribute('aria-selected', String(t === 'results'));
    S.els.ptOutput.setAttribute('aria-selected', String(t === 'output'));
    S.els.results.classList.toggle('hidden', t !== 'results');
    S.els.output.classList.toggle('hidden', t !== 'output');
    S.els.failOnlyLabel.classList.toggle('hidden', t !== 'results');
  }

  // ================================================================ keyboard
  function onKey(e) {
    if (!S) return;
    const mod = e.ctrlKey || e.metaKey;
    if ($('dialog[open]')) return;
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); const t = activeTab(); if (t) saveTab(t); return; }
    if (mod && e.key === 'Enter') { e.preventDefault(); runTests(); return; }
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); toggleSide(); return; }
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'j') { e.preventDefault(); togglePanel(); return; }
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'i') { e.preventDefault(); toggleCoach(); return; }
    if (e.key === 'Escape' && S.drawer) { setDrawer(false); S.els.coachBtn.focus(); }
  }

  // ================================================================ tickets
  function renderTickets() {
    const E = S.els;
    const st = S.tickets ? Object.fromEntries(S.tickets.map((t) => [t.id, t.fixed])) : null;
    const open = S.c.tickets.filter((t) => !(st && st[t.id])).length;
    const cnt = $('.count', E.tabTickets);
    cnt.textContent = st ? `${S.c.tickets.length - open}/${S.c.tickets.length}` : String(S.c.tickets.length);
    cnt.className = `count ${st && !open ? 'green' : ''}`;
    if (S.briefOpen === undefined) {
      S.briefOpen = !store.get(`rp.brief.${user()}.${S.c.id}`, false);
      store.set(`rp.brief.${user()}.${S.c.id}`, true);
    }
    const keep = (key) => (e) => { S[key] = e.currentTarget.open; };
    E.ticketsPane.replaceChildren(
      h('div', { class: 'brief' }, h('details', { open: S.briefOpen || null, ontoggle: keep('briefOpen') },
        h('summary', {}, icon('info', 'sm'), 'The brief', icon('chevron-down', 'sm chev')),
        h('div', { class: 'body' }, S.c.scenario))),
      h('div', { class: 'tickets' }, S.c.tickets.map((t) => {
        const fixed = st ? Boolean(st[t.id]) : null;
        const cls = fixed === null ? 'unknown' : fixed ? 'fixed' : 'open';
        const collapsed = S.collapsedTickets.has(t.id);
        const card = h('article', { class: `tk ${cls} ${collapsed ? 'collapsed' : ''}` },
          h('button', {
            class: 'tk-head', type: 'button', 'aria-expanded': String(!collapsed),
            onclick: () => { if (S.collapsedTickets.has(t.id)) S.collapsedTickets.delete(t.id); else S.collapsedTickets.add(t.id); renderTickets(); },
          },
          h('span', { class: 'tk-state', 'aria-hidden': 'true' }, fixed ? icon('check', 'sm') : null),
          h('div', { class: 'tk-title' }, h('div', { class: 'tk-id' }, t.id), t.title),
          h('span', { class: `sev ${t.severity}` }, t.severity)),
          h('div', { class: 'tk-body' }, t.body),
          h('div', { class: 'tk-meta' }, fixed === null ? 'Not run yet' : fixed ? h('span', { style: 'color:var(--green)' }, 'Its tests pass') : h('span', { style: 'color:var(--amber)' }, 'Open: its tests still fail')));
        return card;
      })),
      h('div', { class: 'local' }, h('details', { open: S.localOpen || null, ontoggle: keep('localOpen') },
        h('summary', {}, icon('terminal', 'sm'), 'Run it on your machine', icon('chevron-down', 'sm chev')),
        localBody())));
  }

  function localBody() {
    const cmd = (text) => h('div', { class: 'cmd' }, h('span', {}, text), h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': `Copy: ${text}`, title: 'Copy', onclick: () => copyText(text) }, icon('copy', 'sm')));
    return h('div', { class: 'body' },
      h('div', {}, 'Download your saved code, try it in your own editor, then paste your fixes back here to grade them.'),
      h('div', {}, h('button', { class: 'btn small', type: 'button', onclick: downloadCode }, icon('download', 'sm'), 'Download my code')),
      S.c.setup && S.c.setup.length ? [h('div', { class: 'faint' }, 'Setup'), S.c.setup.map(cmd)] : null,
      h('div', { class: 'faint' }, 'Run the tests'), cmd(S.c.run_command));
  }

  function runLocally() {
    openModal({ title: 'Run it on your machine', iconName: 'terminal', body: localBody() });
  }

  function updateProgress() {
    const E = S.els;
    const n = S.c.tickets.length;
    const fixed = S.tickets ? S.tickets.filter((t) => t.fixed).length : 0;
    E.ticketBtn.replaceChildren(icon('bug', 'sm'), h('span', {}, h('b', {}, `${fixed}/${n}`), ' fixed'), h('span', { class: 'bar' }, h('i', { style: `width:${n ? (100 * fixed) / n : 0}%` })));
    E.ticketBtn.setAttribute('aria-label', `${fixed} of ${n} tickets fixed. Show tickets.`);
  }

  function updateStatusBadge() {
    const E = S.els;
    E.statusBadge.replaceChildren(
      S.c.solved ? h('span', { class: 'badge solved' }, icon('check', 'sm'), 'Solved') : null,
      S.c.revealed ? h('span', { class: 'badge revealed' }, icon('eye', 'sm'), 'Solution viewed') : null);
  }

  // ================================================================ timer
  function startTimer() {
    const tick = () => {
      if (!S) return;
      const limit = S.c.time_limit_min * 60;
      const now = Math.floor(Date.now() / 1000);
      const left = limit - (now - (S.c.started_at || now));
      const el = S.els.timer;
      el.className = `timer ${left < 0 ? 'over' : left <= 600 ? 'warn' : ''}`;
      el.replaceChildren(icon('clock', 'sm'), h('span', {}, fmtClock(left)));
      el.title = left < 0 ? `Over the ${S.c.time_limit_min} min limit. Keep going; the score counts the overrun.` : `Time left of ${S.c.time_limit_min} min`;
      el.setAttribute('aria-label', left < 0 ? `Over time by ${fmtClock(left).slice(1)}` : `Time left ${fmtClock(left)}`);
      if (left < 0 && !S.warnedOver) {
        S.warnedOver = true;
        if (left > -5) toast("Time's up. Keep going: the score only loses time points for the overrun.", { kind: 'warn', title: 'Over time' });
      }
    };
    tick();
    S.timer = setInterval(tick, 1000);
  }

  // ================================================================ file tree
  const isTestPath = (p) => /(^|\/)(tests?|__tests__|spec|specs)\//.test(p) || /(^|\/)(test_[^/]*|[^/]*_test|tests?)\.py$/.test(p) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(p);
  const isProtected = (p) => (S.prot.has(p) ? S.prot.get(p)
    : (S.c && Array.isArray(S.c.protected) ? S.c.protected.some((pre) => p.startsWith(pre)) : isTestPath(p)));

  function buildTree(paths) {
    const root = { dirs: new Map(), files: [] };
    for (const p of paths) {
      const parts = p.split('/');
      let node = root;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!node.dirs.has(parts[i])) node.dirs.set(parts[i], { dirs: new Map(), files: [], path: parts.slice(0, i + 1).join('/') });
        node = node.dirs.get(parts[i]);
      }
      node.files.push(p);
    }
    return root;
  }

  function fileNode(p, depth, label) {
    const tab = S.tabs.find((t) => t.path === p);
    const btn = h('button', {
      class: `tnode file ${S.active === p ? 'active' : ''}`, type: 'button', title: p,
      'aria-current': S.active === p ? 'true' : null, onclick: () => openFile(p),
    },
    fileBadge(p), h('span', { class: 'name' }, label || p.slice(p.lastIndexOf('/') + 1)),
    isProtected(p) ? h('span', { class: 'lock', title: 'Test file' }, icon('lock', 'sm')) : null,
    tab && tab.dirty ? h('span', { class: 'dirty', title: 'Unsaved changes' }) : S.modified.has(p) ? h('span', { class: 'mod', title: 'Changed this session' }) : null);
    btn.style.setProperty('--depth', depth);
    return btn;
  }

  function renderTree() {
    const E = S.els;
    if (S.filter) {
      const hits = S.files.filter((p) => p.toLowerCase().includes(S.filter));
      E.tree.replaceChildren(...(hits.length ? hits.map((p) => fileNode(p, 0, p)) : [h('div', { class: 'faint small', style: 'padding:10px' }, 'No files match.')]));
      return;
    }
    const kids = [];
    const walk = (node, depth) => {
      for (const [name, d] of [...node.dirs.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        const isOpen = S.openDirs.has(d.path);
        const btn = h('button', {
          class: `tnode dir ${isOpen ? '' : 'closed'}`, type: 'button', 'aria-expanded': String(isOpen),
          onclick: () => { if (S.openDirs.has(d.path)) S.openDirs.delete(d.path); else S.openDirs.add(d.path); renderTree(); },
        }, icon('chevron-down', 'sm chev'), icon('folder', 'sm folder'), h('span', { class: 'name' }, name));
        btn.style.setProperty('--depth', depth);
        kids.push(btn);
        if (isOpen) walk(d, depth + 1);
      }
      for (const p of [...node.files].sort((a, b) => a.localeCompare(b))) kids.push(fileNode(p, depth + 0.35));
    };
    walk(buildTree(S.files), 0);
    E.tree.replaceChildren(...kids);
  }

  // ================================================================ tabs & files
  const activeTab = () => (S && S.active ? S.tabs.find((t) => t.path === S.active) : null);
  const tabsKey = () => `rp.tabs.${user()}.${S.c.id}`;
  const persistTabs = () => store.set(tabsKey(), { paths: S.tabs.map((t) => t.path), active: S.active });

  function detectIndent(text, lang) {
    const m = text.match(/^( +|\t)\S/m);
    if (m && m[1] === '\t') return '\t';
    const lines = text.split('\n').slice(0, 400);
    let min = 99;
    for (const l of lines) { const s = l.match(/^( +)\S/); if (s && s[1].length < min) min = s[1].length; }
    if (min === 2 || min === 4) return ' '.repeat(min);
    return lang === 'python' || lang === 'sql' ? '    ' : '  ';
  }

  async function loadTab(path) {
    const data = await api('GET', `/challenges/${encodeURIComponent(S.c.id)}/file?path=${encodeURIComponent(path)}`);
    if (!S) return null;
    S.prot.set(path, Boolean(data.protected));
    const lang = window.RPHighlight.langFor(path);
    const tab = {
      path, content: data.content, original: data.content, baseline: data.content, protected: Boolean(data.protected), dirty: false,
      lang, indent: detectIndent(data.content, lang), scrollTop: 0, scrollLeft: 0, selStart: 0, selEnd: 0,
    };
    S.tabs.push(tab);
    return tab;
  }

  async function openFile(path, { focus = true } = {}) {
    if (!S) return;
    if (!S.tabs.find((t) => t.path === path)) {
      try { await loadTab(path); } catch (e) { showError(e, () => openFile(path)); return; }
      if (!S) return;
    }
    showTab(path, { focus });
    if (mqMobile.matches) setMTab('code');
  }

  async function closeTab(path) {
    const tab = S.tabs.find((t) => t.path === path);
    if (!tab) return;
    if (tab.dirty) {
      const choice = await confirmDialog({
        title: `Save changes to ${path.split('/').pop()}?`, iconName: 'save',
        message: 'Your changes will be lost if you close it without saving.',
        buttons: [{ label: 'Cancel', value: null, kind: 'ghost' }, { label: "Don't save", value: 'discard', kind: 'danger-ghost' }, { label: 'Save', value: 'save', kind: 'primary' }],
      });
      if (!choice) return;
      if (choice === 'save' && !(await saveTab(tab))) return;
    }
    const i = S.tabs.indexOf(tab);
    S.tabs.splice(i, 1);
    if (S.active === path) {
      const next = S.tabs[i] || S.tabs[i - 1];
      S.active = null;
      if (next) showTab(next.path, { focus: false });
      else { renderEditor(); renderTabs(); renderTree(); }
    } else renderTabs();
    persistTabs();
  }

  function renderTabs() {
    const E = S.els;
    E.edTabs.replaceChildren(...S.tabs.map((t) => {
      const name = t.path.split('/').pop();
      const el = h('div', { class: `ed-tab ${t.path === S.active ? 'active' : ''} ${t.dirty ? 'dirty' : ''}`, title: t.path },
        h('button', { class: 'main', type: 'button', role: 'tab', 'aria-selected': String(t.path === S.active), onclick: () => showTab(t.path) },
          fileBadge(t.path), h('span', {}, name), t.protected ? h('span', { class: 'faint', title: 'Test file' }, icon('lock', 'sm')) : null),
        h('button', { class: 'close', type: 'button', 'aria-label': `Close ${name}${t.dirty ? ' (unsaved changes)' : ''}`, onclick: (e) => { e.stopPropagation(); closeTab(t.path); } },
          h('span', { class: 'd' }), icon('x', 'sm')));
      el.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); closeTab(t.path); } });
      return el;
    }));
    const act = $('.ed-tab.active', E.edTabs);
    if (act) act.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ================================================================ editor
  function bindEditor() {
    const E = S.els;
    const ta = E.ta;
    ta.addEventListener('input', () => {
      const t = activeTab();
      if (!t) return;
      t.content = ta.value;
      const was = t.dirty;
      t.dirty = t.content !== t.original;
      scheduleHighlight();
      updateGutter();
      updateCursor();
      if (was !== t.dirty) { renderTabs(); renderTree(); renderCrumbs(); }
    });
    ta.addEventListener('scroll', syncScroll, { passive: true });
    ta.addEventListener('keyup', updateCursor);
    ta.addEventListener('mouseup', updateCursor);
    ta.addEventListener('focus', updateCursor);
    ta.addEventListener('keydown', editorKey);
  }

  function editorKey(e) {
    const t = activeTab();
    if (!t) return;
    const ta = S.els.ta;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Tab' && !mod && !e.altKey) {
      e.preventDefault();
      const s = ta.selectionStart, en = ta.selectionEnd;
      const multi = ta.value.slice(s, en).includes('\n');
      if (e.shiftKey || multi) shiftLines(e.shiftKey ? -1 : 1);
      else insertText(t.indent);
      return;
    }
    if (e.key === 'Enter' && !mod && !e.shiftKey && !e.altKey && !e.isComposing) {
      e.preventDefault();
      const s = ta.selectionStart;
      const v = ta.value;
      const lineStart = v.lastIndexOf('\n', s - 1) + 1;
      const line = v.slice(lineStart, s);
      let indent = (line.match(/^[ \t]*/) || [''])[0];
      const trimmed = line.trimEnd();
      const opener = t.lang === 'python' ? /:$/ : /[{[(]$/;
      if (opener.test(trimmed) && !(t.lang === 'python' && /^\s*#/.test(trimmed))) indent += t.indent;
      insertText('\n' + indent);
      return;
    }
    if (mod && e.key === '/') { e.preventDefault(); toggleComment(); }
  }

  function insertText(text) {
    const ta = S.els.ta;
    ta.focus();
    let ok = false;
    try { ok = document.execCommand('insertText', false, text); } catch { ok = false; }
    if (!ok) {
      ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input'));
    }
  }

  function selectLines() {
    const ta = S.els.ta;
    const v = ta.value;
    const s = ta.selectionStart;
    let en = ta.selectionEnd;
    if (en > s && v[en - 1] === '\n') en--;
    const start = v.lastIndexOf('\n', s - 1) + 1;
    let end = v.indexOf('\n', en);
    if (end === -1) end = v.length;
    return { start, end, lines: v.slice(start, end).split('\n') };
  }

  function replaceLines(start, end, newText) {
    const ta = S.els.ta;
    ta.setSelectionRange(start, end);
    insertText(newText);
    ta.setSelectionRange(start, start + newText.length);
    updateCursor();
  }

  function shiftLines(dir) {
    const t = activeTab();
    const { start, end, lines } = selectLines();
    const unit = t.indent;
    const out = lines.map((l) => {
      if (dir > 0) return l.length ? unit + l : l;
      if (l.startsWith(unit)) return l.slice(unit.length);
      if (l.startsWith('\t')) return l.slice(1);
      return l.replace(/^ {1,4}/, '');
    });
    const text = out.join('\n');
    if (text !== lines.join('\n')) replaceLines(start, end, text);
  }

  function toggleComment() {
    const t = activeTab();
    const mark = window.RPHighlight.comment(t.lang);
    if (!mark) { toast('Line comments are not available for this file type.', { duration: 2200 }); return; }
    const { start, end, lines } = selectLines();
    const body = lines.filter((l) => l.trim());
    const all = body.length && body.every((l) => l.trimStart().startsWith(mark));
    const minIndent = Math.min(...body.map((l) => l.match(/^[ \t]*/)[0].length));
    const out = lines.map((l) => {
      if (!l.trim()) return l;
      if (all) return l.replace(new RegExp(`^([ \\t]*)${mark.replace(/[/]/g, '\\/')} ?`), '$1');
      return l.slice(0, minIndent) + mark + ' ' + l.slice(minIndent);
    });
    replaceLines(start, end, out.join('\n'));
  }

  let hlFrame = 0;
  function scheduleHighlight() {
    if (hlFrame) return;
    hlFrame = requestAnimationFrame(() => { hlFrame = 0; paintHighlight(); });
  }
  function paintHighlight() {
    const t = activeTab();
    if (!t || !S) return;
    const E = S.els;
    const text = t.content;
    const plain = text.length > PLAIN_CHARS || E.lines > PLAIN_LINES;
    E.ed.classList.toggle('plain', plain);
    if (plain) { E.hl.textContent = ''; return; }
    // the trailing newline keeps the overlay as tall as the textarea's last empty line
    E.hl.innerHTML = window.RPHighlight.highlight(text, t.lang) + '\n';
  }

  function updateGutter() {
    const E = S.els;
    const t = activeTab();
    let n = 1;
    const v = t ? t.content : '';
    for (let i = v.indexOf('\n'); i !== -1; i = v.indexOf('\n', i + 1)) n++;
    if (n !== E.lines) {
      E.lines = n;
      let s = '';
      for (let i = 1; i <= n; i++) s += i + '\n';
      E.gutterPre.textContent = s;
    }
  }

  function syncScroll() {
    const E = S.els;
    const x = E.ta.scrollLeft, y = E.ta.scrollTop;
    E.hl.style.transform = `translate(${-x}px,${-y}px)`;
    E.gutterPre.style.transform = `translateY(${-y}px)`;
    placeCurLine();
  }

  function updateCursor() {
    const E = S.els;
    const t = activeTab();
    if (!t) return;
    const v = E.ta.value;
    const pos = E.ta.selectionStart;
    let line = 0;
    for (let i = v.indexOf('\n'); i !== -1 && i < pos; i = v.indexOf('\n', i + 1)) line++;
    const col = pos - (v.lastIndexOf('\n', pos - 1) + 1);
    E.curLineIdx = line;
    placeCurLine();
    const sel = Math.abs(E.ta.selectionEnd - E.ta.selectionStart);
    E.edStatus.replaceChildren(
      h('span', {}, `Ln ${line + 1}, Col ${col + 1}`),
      sel ? h('span', {}, `${sel} selected`) : null,
      h('span', {}, plural(E.lines, 'line')),
      h('span', { class: 'r' },
        E.ed.classList.contains('plain') ? h('span', { style: 'color:var(--amber)' }, 'Large file: highlighting off') : null,
        h('span', {}, t.indent === '\t' ? 'Tabs' : `Spaces: ${t.indent.length}`),
        h('span', {}, window.RPHighlight.label(t.lang))));
  }

  function placeCurLine() {
    const E = S.els;
    const top = 10 + (E.curLineIdx || 0) * LH - E.ta.scrollTop;
    E.curline.style.transform = `translateY(${top}px)`;
    E.curnum.style.top = `${top}px`;
    E.curnum.textContent = String((E.curLineIdx || 0) + 1);
    E.curnum.style.visibility = top < -LH || top > E.ta.clientHeight ? 'hidden' : 'visible';
  }

  function refreshEditorGeometry() { requestAnimationFrame(() => { if (S && activeTab()) { syncScroll(); updateCursor(); } }); }

  function renderCrumbs() {
    const E = S.els;
    const t = activeTab();
    if (!t) { E.crumbs.replaceChildren(); return; }
    const dir = t.path.includes('/') ? t.path.slice(0, t.path.lastIndexOf('/') + 1) : '';
    E.crumbs.replaceChildren(
      h('span', { class: 'path' }, h('bdi', {}, h('span', { class: 'faint' }, dir), h('span', { style: 'color:var(--text)' }, t.path.split('/').pop()))),
      h('div', { class: 'state' },
        t.protected ? h('span', { class: 'badge', style: 'height:20px' }, icon('lock', 'sm'), 'test file') : null,
        t.dirty ? h('span', { class: 'save-state dirty' }, '● Unsaved') : h('span', { class: 'save-state saved' }, icon('check', 'sm'), 'Saved'),
        h('button', { class: 'btn ghost small', type: 'button', disabled: !t.dirty, onclick: () => saveTab(t), title: `Save (${MOD}+S)` }, icon('save', 'sm'), 'Save')));
    E.edWarn.classList.toggle('hidden', !t.protected);
  }

  function renderEditor() {
    const E = S.els;
    const t = activeTab();
    for (const el of [E.crumbs, E.ed, E.edStatus]) el.classList.toggle('hidden', !t);
    E.edEmpty.classList.toggle('hidden', Boolean(t));
    if (!t) {
      E.edWarn.classList.add('hidden');
      renderShare();
      const suggestions = S.files.filter((p) => !isTestPath(p) && !/(^|\/)\.|__init__\.py$|readme|license|package-lock|requirements|\.(lock|txt|cfg|ini|toml)$/i.test(p))
        .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b)).slice(0, 6);
      E.edEmpty.replaceChildren(
        h('div', { class: 'ei' }, icon('code', 'xl')),
        h('h3', {}, 'Open a file to start fixing'),
        h('p', { class: 'small' }, 'Read the tickets, run the tests, then open the code they point at.'),
        suggestions.length ? h('div', { class: 'quick-files' }, suggestions.map((p) => h('button', { type: 'button', onclick: () => openFile(p) }, fileBadge(p), p))) : null,
        h('div', { class: 'shortcut-hints' },
          h('span', {}, kbd(MOD, 'S')), h('span', {}, 'save'),
          h('span', {}, kbd(MOD, 'Enter')), h('span', {}, 'run the tests'),
          h('span', {}, kbd('?')), h('span', {}, 'all shortcuts')));
      E.ta.value = '';
    }
  }

  function showTab(path, { focus = true } = {}) {
    const E = S.els;
    const prev = activeTab();
    if (prev && prev.path !== path) {
      prev.scrollTop = E.ta.scrollTop; prev.scrollLeft = E.ta.scrollLeft;
      prev.selStart = E.ta.selectionStart; prev.selEnd = E.ta.selectionEnd;
    }
    const t = S.tabs.find((x) => x.path === path);
    if (!t) return;
    S.active = path;
    renderEditor();
    if (E.ta.value !== t.content || prev !== t) E.ta.value = t.content;
    E.lines = -1;
    updateGutter();
    paintHighlight();
    E.ta.setSelectionRange(t.selStart, t.selEnd);
    E.ta.scrollTop = t.scrollTop; E.ta.scrollLeft = t.scrollLeft;
    syncScroll();
    updateCursor();
    renderTabs();
    renderCrumbs();
    renderTree();
    renderShare();
    persistTabs();
    if (focus && !mqMobile.matches) E.ta.focus({ preventScroll: true });
    // reveal the file in the tree
    const parts = path.split('/');
    let added = false;
    for (let i = 1; i < parts.length; i++) { const d = parts.slice(0, i).join('/'); if (!S.openDirs.has(d)) { S.openDirs.add(d); added = true; } }
    if (added) renderTree();
  }

  async function saveTab(t) {
    if (!t || !S) return true;
    if (!t.dirty) return true;
    const snapshot = t.content;
    try {
      await api('PUT', `/challenges/${encodeURIComponent(S.c.id)}/file`, { path: t.path, content: snapshot });
    } catch (e) {
      showError(e, () => saveTab(t));
      return false;
    }
    if (!S) return true;
    t.original = snapshot;
    t.dirty = t.content !== t.original;
    if (t.original !== t.baseline) S.modified.add(t.path); else S.modified.delete(t.path);
    store.set(`rp.mod.${user()}.${S.c.id}`, [...S.modified], sessionStorage);
    renderTabs(); renderTree();
    if (t.path === S.active) renderCrumbs();
    return true;
  }

  async function saveAll() {
    if (!S) return true;
    for (const t of S.tabs.filter((x) => x.dirty)) if (!(await saveTab(t))) return false;
    return true;
  }

  // ================================================================ test runs
  function setBusy(kind) {
    S.busy = kind;
    const E = S.els;
    E.runBtn.disabled = Boolean(kind);
    E.submitBtn.disabled = Boolean(kind);
    E.runBtn.replaceChildren(kind === 'run' ? h('span', { class: 'spin' }) : icon('play', 'sm'), h('span', { class: 'lbl' }, kind === 'run' ? 'Running…' : 'Run tests'), kind ? null : h('span', { class: 'kbd-hint lbl-wide' }, `${MOD}↵`));
    E.submitBtn.replaceChildren(kind === 'submit' ? h('span', { class: 'spin' }) : icon('submit', 'sm'), h('span', { class: 'lbl' }, kind === 'submit' ? 'Grading…' : 'Submit'));
    E.panelLoading.classList.toggle('hidden', !kind);
    renderRunState();
    renderResults();
  }

  function renderRunState() {
    const E = S.els;
    const r = S.c.last_run;
    if (S.busy) {
      E.runState.replaceChildren(h('span', { class: 'spin' }), S.busy === 'run' ? 'Running the tests in a sandbox…' : 'Grading with the hidden checks…');
    } else if (r && r.total) {
      E.runState.replaceChildren(h('span', { style: `color:var(--${r.passed === r.total ? 'green' : 'red'})` }, `${r.passed}/${r.total} passing`), r.duration_s !== undefined && r.duration_s !== null ? h('span', { class: 'faint' }, ` · ${Number(r.duration_s).toFixed(1)}s`) : null);
    } else if (r && r.error) {
      E.runState.replaceChildren(h('span', { style: 'color:var(--red)' }, 'Run failed'));
    } else E.runState.replaceChildren();
    const cnt = $('.count', E.ptResults);
    const failed = r && r.tests ? r.tests.filter((t) => t.status === 'failed').length : 0;
    cnt.classList.toggle('hidden', !r || (!r.total && !r.error));
    cnt.className = `count ${!r || (!r.total && !r.error) ? 'hidden' : failed || r.error ? 'red' : 'green'}`;
    cnt.textContent = r && r.error && !r.total ? '!' : failed ? String(failed) : '✓';
    const dot = $('[data-k="results"] .badge-dot', E.mtabs);
    if (dot) {
      dot.classList.toggle('hidden', !r || (!failed && !r.error && !r.total));
      dot.classList.toggle('green', Boolean(r && !failed && !r.error));
      dot.textContent = r && (failed || r.error) ? String(failed || '!') : '✓';
    }
  }

  function renderResults() {
    const E = S.els;
    const r = S.c.last_run;
    if (!r) {
      E.results.replaceChildren(S.busy ? h('div', { class: 'panel-empty' }, h('span', { class: 'spin' }), 'Running the tests…')
        : h('div', { class: 'panel-empty' }, icon('flask', 'xl'), h('b', {}, 'No test run yet'), h('span', { class: 'faint' }, 'Run the tests to see which ones fail and why.'),
          h('button', { class: 'btn primary small', type: 'button', onclick: runTests }, icon('play', 'sm'), 'Run tests', h('span', { class: 'kbd-hint' }, `${MOD}↵`))));
      return;
    }
    const tests = r.tests || [];
    const passed = tests.filter((t) => t.status === 'passed').length;
    const failed = tests.filter((t) => t.status === 'failed').length;
    const skipped = tests.filter((t) => t.status === 'skipped').length;
    const fixed = (r.tickets || []).filter((t) => t.fixed).length;
    const order = { failed: 0, skipped: 1, passed: 2 };
    const shown = [...tests].sort((a, b) => (order[a.status] ?? 1) - (order[b.status] ?? 1)).filter((t) => !S.failingOnly || t.status === 'failed');
    const total = tests.length;
    const bar = h('div', { class: 'res-bar', 'aria-hidden': 'true' },
      h('i', { style: `width:${total ? (100 * passed) / total : 0}%` }), h('i', { class: 'sk', style: `width:${total ? (100 * skipped) / total : 0}%` }));
    E.results.replaceChildren(h('div', { class: `res ${S.busy ? 'stale' : ''}` },
      h('div', { class: 'res-summary' },
        h('div', { class: 'res-score' }, h('b', {}, `${r.passed}/${r.total}`), h('span', {}, 'tests passing')),
        bar,
        h('div', { class: 'res-chips' },
          h('span', { class: 'pill pass' }, icon('check', 'sm'), `${passed} passed`),
          failed ? h('span', { class: 'pill fail' }, icon('x', 'sm'), `${failed} failed`) : null,
          skipped ? h('span', { class: 'pill' }, `${skipped} skipped`) : null,
          h('span', { class: 'pill' }, icon('bug', 'sm'), `${fixed}/${S.c.tickets.length} tickets`),
          r.duration_s !== undefined && r.duration_s !== null ? h('span', { class: 'pill' }, icon('clock', 'sm'), `${Number(r.duration_s).toFixed(1)}s`) : null)),
      r.error ? h('div', { class: 'banner err' }, icon('alert'), h('div', { class: 'grow' }, h('b', {}, 'The test run hit a problem. '), r.error),
        total ? h('button', { class: 'btn small', type: 'button', onclick: () => setPanelTab('output') }, 'Full output') : null) : null,
      r.tests_changed && r.tests_changed.length ? h('div', { class: 'banner warn' }, icon('alert'), h('div', { class: 'grow' }, `You changed test files (${r.tests_changed.join(', ')}). They are restored to the original when you submit.`)) : null,
      r.total && r.passed === r.total && !r.error ? h('div', { class: 'banner ok' }, icon('check'), h('div', { class: 'grow' }, h('b', {}, 'All visible tests pass. '), 'Submit to run the hidden checks and get your score.'),
        h('button', { class: 'btn success small', type: 'button', onclick: submit }, icon('submit', 'sm'), 'Submit')) : null,
      shown.length ? h('ul', { class: 'tlist', 'aria-label': 'Tests' }, shown.map((t) => h('li', { class: t.status },
        h('span', { class: `st ${t.status}`, 'aria-label': t.status }, icon(t.status === 'passed' ? 'check' : t.status === 'failed' ? 'x' : 'minus', 'sm')),
        h('span', { class: 'nm', title: t.id || t.name }, t.name),
        t.status === 'failed' ? h('button', { class: 'btn ghost small', type: 'button', onclick: () => showInOutput(t.base || t.name) }, 'Show in output') : null)))
        : total ? h('div', { class: 'faint small' }, 'No failing tests. Untick "Failing only" to see them all.') : null,
      !total ? h('pre', { class: 'out-pre', style: 'border:1px solid var(--border);border-radius:var(--radius);background:var(--code-bg)' }, r.output || '(no output)') : null));
  }

  function renderOutput() {
    const E = S.els;
    const r = S.c.last_run;
    if (!r) { E.output.replaceChildren(h('div', { class: 'panel-empty' }, icon('terminal', 'xl'), 'The raw test output appears here after a run.')); return; }
    const text = r.output || '(no output)';
    const pre = h('pre', { class: 'out-pre' });
    const term = S.outputMark;
    let first = null;
    if (term && text.includes(term)) {
      for (const line of text.split('\n')) {
        if (line.includes(term)) { const m = h('mark', {}, line); if (!first) first = m; pre.append(m, '\n'); } else pre.append(line + '\n');
      }
    } else pre.textContent = text;
    E.output.replaceChildren(h('div', { class: 'out-tools' }, h('button', { class: 'btn small', type: 'button', onclick: () => copyText(text) }, icon('copy', 'sm'), 'Copy')), pre);
    if (first) requestAnimationFrame(() => first.scrollIntoView({ block: 'center' }));
  }

  function showInOutput(name) {
    S.outputMark = name;
    renderOutput();
    setPanelTab('output');
  }

  async function runTests() {
    if (!S || S.busy) return;
    if (!(await saveAll())) return;
    togglePanel(true);
    if (mqMobile.matches) setMTab('results');
    setPanelTab('results');
    setBusy('run');
    const cid = S.c.id;
    try {
      const r = await api('POST', `/challenges/${encodeURIComponent(cid)}/run`);
      if (!S || S.c.id !== cid) return;
      S.c.last_run = r;
      S.tickets = r.tickets || S.tickets;
      S.outputMark = null;
      renderOutput();
      if (r.total && r.passed === r.total && !r.error) toast('All visible tests pass. Submit to run the hidden checks.', { kind: 'success', title: 'Green!', action: { label: 'Submit now', fn: submit } });
      else if (r.error && !r.total) setPanelTab('results');
    } catch (e) {
      showError(e, runTests);
    } finally {
      if (S && S.c.id === cid) { setBusy(null); renderTickets(); updateProgress(); }
    }
  }

  async function submit() {
    if (!S || S.busy) return;
    if (!(await saveAll())) return;
    setBusy('submit');
    const cid = S.c.id;
    try {
      const g = await api('POST', `/challenges/${encodeURIComponent(cid)}/submit`);
      if (!S || S.c.id !== cid) return;
      S.tickets = g.tickets || S.tickets;
      S.c.last_grade = g;
      S.c.attempts = (S.c.attempts || 0) + 1;
      if (g.solved) S.c.solved = true;
      if (!g.revealed && (S.c.best_score === null || S.c.best_score === undefined || g.score > S.c.best_score)) S.c.best_score = g.score;
      updateStatusBadge();
      showGrade(g);
    } catch (e) {
      showError(e, submit);
    } finally {
      if (S && S.c.id === cid) { setBusy(null); renderTickets(); updateProgress(); }
    }
  }

  function showGrade(g) {
    const C = 2 * Math.PI * 56;
    const color = g.solved ? 'var(--green)' : g.visible.failing.length ? 'var(--red)' : 'var(--amber)';
    const fg = document.createElementNS(SVG_NS, 'circle');
    const ring = h('div', { class: 'ring', role: 'img', 'aria-label': `Score ${g.score} out of 100` });
    ring.style.setProperty('--ring', color);
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 132 132');
    const bg = document.createElementNS(SVG_NS, 'circle');
    for (const c of [bg, fg]) { c.setAttribute('cx', '66'); c.setAttribute('cy', '66'); c.setAttribute('r', '56'); }
    bg.setAttribute('class', 'bg'); fg.setAttribute('class', 'fg');
    fg.setAttribute('stroke-dasharray', String(C));
    fg.setAttribute('stroke-dashoffset', String(C));
    svg.append(bg, fg);
    ring.append(svg, h('div', { class: 'val' }, h('b', {}, String(g.score)), h('span', {}, 'of 100')));
    const mins = Math.round(g.elapsed_s / 60);
    const bdRow = (label, val, max, c, why) => {
      const row = h('div', { class: 'bd-row' }, h('span', {}, label), h('div', { class: 'bar' }, h('i', { style: 'width:0%' })), h('span', { class: 'num' }, h('b', {}, String(val)), ` /${max}`), why ? h('div', { class: 'why' }, why) : null);
      row.style.setProperty('--c', c);
      row.dataset.w = String((100 * val) / max);
      return row;
    };
    const rows = [
      bdRow('Correctness', g.breakdown.correctness, 70, 'var(--green)', `${g.passed} of ${g.total} checks pass`),
      bdRow('Time', g.breakdown.time, 15, 'var(--blue)', `${mins} of ${Math.round(g.time_limit_s / 60)} min used`),
      bdRow('Independence', g.breakdown.independence, 15, 'var(--purple)', `${plural(g.hint_points_used, 'hint point')} used`),
    ];
    const tile = (label, ic, part) => h('div', { class: `check-tile ${part.passed === part.total ? 'good' : 'bad'}` },
      h('div', { class: 'k' }, icon(ic, 'sm'), label), h('div', { class: 'v' }, `${part.passed}/${part.total}`));
    const failList = (label, list) => (list.length ? h('details', { class: 'fail-list', open: list.length <= 6 || null },
      h('summary', {}, `${label} (${list.length})`),
      h('ul', { class: 'tlist' }, list.map((n) => h('li', { class: 'failed' }, h('span', { class: 'st failed' }, icon('x', 'sm')), h('span', { class: 'nm' }, n))))) : null);
    const confetti = g.solved && !REDUCED_MOTION.matches ? h('div', { class: 'celebrate', 'aria-hidden': 'true' }, Array.from({ length: 46 }, (_, i) => {
      const p = h('i');
      const colors = ['#7c6cff', '#3ecf8e', '#f5b041', '#5ea2ff', '#ff6369', '#c08cff'];
      p.style.left = `${Math.random() * 100}%`;
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = `${Math.random() * 0.5}s`;
      p.style.setProperty('--dx', `${(Math.random() - 0.5) * 220}px`);
      p.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
      return p;
    })) : null;
    const m = openModal({
      title: g.solved ? 'Solved! Every check passes' : 'Submission graded',
      subtitle: `${S.c.title} · attempt ${S.c.attempts || 1}`,
      iconName: g.solved ? 'trophy' : 'target', iconKind: g.solved ? '' : 'warn',
      body: [
        h('div', { class: 'grade-top' }, ring, h('div', { class: 'grade-main' },
          h('h3', {}, g.solved ? 'Great debugging.' : g.visible.failing.length ? 'Not solved yet' : 'Close: the hidden checks caught something'),
          h('div', { class: `banner ${g.solved ? 'ok' : 'warn'}` }, icon(g.solved ? 'check' : 'info'), h('div', { class: 'grow' }, g.verdict)))),
        h('div', { class: 'bd' }, rows),
        h('div', { class: 'checks' }, tile('Visible tests', 'flask', g.visible), tile('Hidden checks', 'shield', g.hidden)),
        g.tickets && g.tickets.length ? h('div', { class: 'res-chips', style: 'margin-bottom:8px' }, g.tickets.map((t) => h('span', { class: `pill ${t.fixed ? 'pass' : 'fail'}` }, icon(t.fixed ? 'check' : 'x', 'sm'), t.id))) : null,
        g.revealed ? h('div', { class: 'banner info', style: 'margin-top:8px' }, icon('eye'), h('div', { class: 'grow' }, 'You viewed the solution for this challenge, so this score does not count as your best.')) : null,
        g.tests_restored && g.tests_restored.length ? h('div', { class: 'banner warn', style: 'margin-top:8px' }, icon('alert'), h('div', { class: 'grow' }, `Test files you changed were restored before grading: ${g.tests_restored.join(', ')}`)) : null,
        failList('Failing visible tests', g.visible.failing),
        failList('Failing hidden checks', g.hidden.failing),
      ],
      footer: g.solved
        ? [h('a', { class: 'btn ghost', href: '#/', onclick: () => m.close() }, icon('arrow-left', 'sm'), 'All challenges'), h('button', { class: 'btn primary', type: 'button', onclick: () => m.close() }, 'Done')]
        : [h('button', { class: 'btn ghost', type: 'button', onclick: () => { m.close(); toggleCoach(); } }, icon('sparkles', 'sm'), 'Ask the coach'), h('button', { class: 'btn primary', type: 'button', onclick: () => m.close() }, 'Keep working')],
    });
    if (confetti) { m.card.style.position = 'relative'; m.card.append(confetti); }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      fg.setAttribute('stroke-dashoffset', String(C * (1 - Math.max(0, Math.min(100, g.score)) / 100)));
      for (const r of rows) $('.bar i', r).style.width = `${r.dataset.w}%`;
    }));
  }

  // ================================================================ more menu actions
  async function downloadCode() {
    if (!S) return;
    if (hasDirty() && !(await saveAll())) return;
    const a = h('a', { href: `/api/challenges/${encodeURIComponent(S.c.id)}/download`, download: `${S.c.id}.zip`, class: 'hidden' });
    document.body.append(a);
    a.click();
    a.remove();
    toast('Your saved code is downloading as a zip.', { kind: 'success', duration: 2500 });
  }

  async function resetChallenge() {
    if (!S) return;
    const choice = await confirmDialog({
      title: 'Reset the code?', danger: true, iconName: 'reset',
      message: 'Every file goes back to the original buggy version. Your edits will be lost.',
      details: h('div', { class: 'info-note small', style: 'margin-top:12px' },
        h('b', {}, 'Fresh attempt'), ' also restarts the timer and gives back your hint points, and you pick the coach mode and hint limit again. ',
        h('b', {}, 'Keep timer'), ' resets the code only.'),
      buttons: [
        { label: 'Cancel', value: null, kind: 'ghost' },
        { label: 'Reset, keep timer', value: 'keep', kind: 'outline' },
        { label: 'Reset as fresh attempt', value: 'fresh', kind: 'danger' },
      ],
    });
    if (!choice || !S) return;
    const cid = S.c.id;
    let body = { restart_timer: choice === 'fresh' };
    if (choice === 'fresh') {
      const picked = await attemptSetup(S.c, { fresh: true });
      if (!picked || !S || S.c.id !== cid) return;
      body = { ...body, ...picked };
    }
    try {
      await api('POST', `/challenges/${encodeURIComponent(cid)}/reset`, body);
    } catch (e) { showError(e); return; }
    try { sessionStorage.removeItem(chatKey()); } catch { /* blocked */ }
    store.del(`rp.mod.${user()}.${cid}`, sessionStorage);
    discardAll();
    await open(cid, { force: true });
    toast(choice === 'fresh' ? 'Code reset. The timer and hint points start again.' : 'Code reset to the original. Your timer keeps running.', { kind: 'success', title: 'Reset done' });
  }

  async function reveal() {
    if (!S) return;
    const ok = await confirmDialog({
      title: 'Show the full solution?', danger: true, iconName: 'eye',
      message: 'Try the Explain hint level first. After you look, your best score for this challenge no longer counts.',
      buttons: [{ label: 'Not yet', value: false, kind: 'ghost' }, { label: 'Show the solution', value: true, kind: 'danger' }],
    });
    if (!ok || !S) return;
    let r;
    try { r = await api('POST', `/challenges/${encodeURIComponent(S.c.id)}/reveal`, { confirm: true }); } catch (e) { showError(e); return; }
    S.c.revealed = true;
    updateStatusBadge();
    const diff = h('div', { class: 'diff' }, r.patch.split('\n').map((l) => h('div', {
      class: l.startsWith('+++') || l.startsWith('---') || l.startsWith('diff ') ? 'file' : l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : l.startsWith('@@') ? 'hunk' : '',
    }, l || ' ')));
    openModal({
      title: 'Solution', subtitle: S.c.title, size: 'wide', iconName: 'eye',
      body: [
        r.notes.map((n) => h('div', { class: 'sol-note' },
          h('h4', {}, h('span', { class: 'tk-id' }, n.ticket), n.title),
          h('dl', {},
            h('dt', {}, 'Where'), h('dd', {}, n.where || '–'),
            h('dt', {}, 'Cause'), h('dd', {}, n.cause || '–'),
            h('dt', {}, 'Fix'), h('dd', {}, n.fix || '–'),
            h('dt', {}, 'Remember'), h('dd', {}, n.lesson || '–')))),
        h('h3', { style: 'margin:16px 0 8px;font-size:14px' }, 'Diff'),
        diff,
      ],
    });
  }

  // ================================================================ attempt setup
  /** Before an attempt starts: pick the coach mode and the hint limit. Resolves to the choice, or null. */
  function attemptSetup(c, { fresh = false } = {}) {
    return new Promise((resolve) => {
      const modes = AI.modes && AI.modes.length ? AI.modes : null;
      const min = AI.budgetMin ?? 0;
      const max = AI.budgetMax ?? 30;
      let mode = (c.coach_mode && modeInfo(c.coach_mode)) ? c.coach_mode : (AI.defaultMode || 'medium');
      let budget = modes ? modeInfo(mode).default_budget : 12;
      let touched = false;
      const desc = h('p', { class: 'small muted', style: 'margin:8px 0 0;min-height:2.6em' });
      const levelsLine = h('p', { class: 'tiny faint', style: 'margin:4px 0 0' });
      const modeBtns = (modes || []).map((m) => h('button', { type: 'button', 'aria-pressed': 'false', 'data-mode': m.id, onclick: () => pickMode(m.id) }, m.label));
      const range = h('input', { type: 'range', min: String(min), max: String(max), step: '1', 'aria-label': 'Hint limit in points', style: 'flex:1' });
      const num = h('input', { type: 'number', min: String(min), max: String(max), step: '1', inputmode: 'numeric', 'aria-label': 'Hint limit in points', style: 'width:72px' });
      const budgetNote = h('div', { class: 'field-hint' });
      function show() {
        for (const b of modeBtns) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
        const m = modeInfo(mode);
        if (m) {
          desc.textContent = m.desc;
          levelsLine.textContent = 'Hint levels: ' + m.levels.map((l) => `${l.name} (${plural(l.cost, 'pt')})`).join(' · ');
        }
        range.value = String(budget); num.value = String(budget);
        budgetNote.textContent = budget === 0 ? 'The coach is off for this attempt.'
          : `Up to ${plural(budget, 'point')} of hints. Unused points help your independence score.`;
      }
      function pickMode(id) {
        mode = id;
        if (!touched) budget = modeInfo(id).default_budget;
        show();
      }
      function setBudget(v) {
        const n = Math.round(Number(v));
        if (!Number.isFinite(n)) return;
        budget = Math.max(min, Math.min(max, n)); touched = true; show();
      }
      range.addEventListener('input', () => setBudget(range.value));
      num.addEventListener('change', () => setBudget(num.value));
      let m;
      const startBtn = h('button', { class: 'btn primary', type: 'button', onclick: () => m.close({ coach_mode: mode, hint_budget: budget }) }, fresh ? 'Start fresh attempt' : 'Start challenge');
      m = openModal({
        title: fresh ? 'Set up your fresh attempt' : 'Before you start', subtitle: c.title, size: 'narrow', iconName: 'sparkles',
        body: [
          h('p', { class: 'small muted', style: 'margin:0' }, "These stay fixed until you reset as a fresh attempt, so pick what you'd allow yourself in the real round."),
          modes ? h('div', { class: 'field' }, h('label', {}, 'Coach mode'),
            h('div', { class: 'seg', role: 'group', 'aria-label': 'Coach mode', style: 'width:100%' }, modeBtns.map((b) => { b.style.flex = '1'; b.style.justifyContent = 'center'; return b; })),
            desc, levelsLine) : null,
          h('div', { class: 'field' }, h('label', {}, 'Hint limit (points)'),
            h('div', { style: 'display:flex;gap:10px;align-items:center' }, range, num), budgetNote),
        ],
        footer: [h('button', { class: 'btn ghost', type: 'button', onclick: () => m.close(null) }, 'Cancel'), startBtn],
        onClose: (v) => resolve(v || null),
      });
      show();
      startBtn.focus();
    });
  }

  // ================================================================ coach
  const chatKey = () => `rp.chat.${user()}.${S.c.id}`;
  function getChat() { try { return JSON.parse(sessionStorage.getItem(chatKey()) || '[]'); } catch { return []; } }
  function setChat(v) { try { sessionStorage.setItem(chatKey(), JSON.stringify(v.slice(-30))); } catch { /* full */ } }

  function buildCoach() {
    const E = S.els;
    E.coachModel = h('div', { class: 'model' });
    E.modeBadge = h('span', { class: `badge coach-mode ${S.c.coach_mode || 'medium'}`, title: (modeInfo(S.c.coach_mode) || {}).desc || '' }, `${(modeInfo(S.c.coach_mode) || { label: 'Medium' }).label} mode`);
    E.levelBtns = S.levels.map((l) => h('button', { type: 'button', 'aria-pressed': 'false', 'data-level': String(l.n), title: l.desc, onclick: () => setLevel(l.n) },
      l.name, h('small', {}, `${AI.cost(l.n)} pt${AI.cost(l.n) === 1 ? '' : 's'}`)));
    E.levelDesc = h('div', { class: 'level-desc' });
    E.meter = h('div', { class: 'meter' }, h('i'));
    E.budgetText = h('span', {});
    E.share = h('input', { type: 'checkbox', checked: store.get('rp.share', true) !== false });
    E.share.addEventListener('change', () => store.set('rp.share', E.share.checked));
    E.shareName = h('span', {});
    E.chat = h('div', { class: 'chat', role: 'log', 'aria-live': 'polite', 'aria-label': 'Coach conversation' });
    E.q = h('textarea', { rows: '1', placeholder: 'Ask for a hint…', 'aria-label': 'Ask the Debug Coach' });
    E.askBtn = h('button', { class: 'btn primary', type: 'button', 'aria-label': 'Send', title: 'Send (Enter)', onclick: ask }, icon('send', 'sm'));
    E.costHint = h('span', {});
    E.q.addEventListener('input', autoGrow);
    E.q.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.stopPropagation(); ask(); }
    });
    E.coach = h('aside', { class: 'ws-right coach', 'aria-label': 'Debug Coach' },
      h('div', { class: 'coach-head' },
        h('div', { class: 'coach-title' },
          h('span', { class: 'ci' }, icon('sparkles')),
          h('div', { style: 'min-width:0' }, h('h2', {}, 'Debug Coach ', E.modeBadge), E.coachModel),
          h('div', { class: 'acts' },
            h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'AI coach settings', title: 'AI settings', onclick: openSettings }, icon('sliders', 'sm')),
            h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Clear the conversation', title: 'Clear conversation', onclick: clearChat }, icon('trash', 'sm')),
            h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Close the coach', title: `Close (${MOD}+I)`, onclick: () => toggleCoach() }, icon('x', 'sm')))),
        h('div', { class: 'seg levels', role: 'group', 'aria-label': 'Hint level' }, E.levelBtns),
        E.levelDesc,
        h('div', { class: 'budget' }, h('div', { class: 'row' }, h('span', {}, 'Hints left'), E.budgetText), E.meter),
        h('label', { class: 'share' }, E.share, h('span', {}, 'Let the coach see ', E.shareName))),
      E.chat,
      h('div', { class: 'coach-input' },
        h('div', { class: 'composer' }, E.q, E.askBtn),
        h('div', { class: 'coach-hint' }, h('span', {}, kbd('Enter'), ' send · ', kbd('Shift', 'Enter'), ' new line'), E.costHint)));
    setLevel(S.levels[0].n);
  }

  function autoGrow() {
    const q = S.els.q;
    q.style.height = 'auto';
    q.style.height = `${Math.min(160, q.scrollHeight)}px`;
  }

  function setLevel(n) {
    S.level = n;
    const E = S.els;
    for (const b of E.levelBtns) b.setAttribute('aria-pressed', String(Number(b.dataset.level) === n));
    E.levelDesc.textContent = lv(n).desc;
    renderCoachState();
  }

  function renderShare() {
    if (!S) return;
    const t = activeTab();
    S.els.shareName.replaceChildren(t ? h('code', { title: t.path }, t.path.split('/').pop()) : 'the file I open');
  }

  function renderCoachState() {
    if (!S) return;
    const E = S.els;
    const ready = AI.ready();
    E.coachModel.className = `model ${ready ? 'ok' : ''}`;
    E.coachModel.textContent = ready ? AI.label() : 'Not set up yet';
    const used = S.c.hint_points_used || 0;
    const budget = S.c.hint_budget ?? AI.hintBudget;
    const left = Math.max(0, budget - used);
    const pct = budget ? Math.min(100, (100 * used) / budget) : 100;
    E.meter.className = `meter ${pct >= 85 ? 'high' : pct >= 50 ? 'mid' : ''}`;
    $('i', E.meter).style.width = `${pct}%`;
    E.meter.setAttribute('role', 'meter');
    E.meter.setAttribute('aria-valuemin', '0'); E.meter.setAttribute('aria-valuemax', String(budget)); E.meter.setAttribute('aria-valuenow', String(used));
    E.meter.setAttribute('aria-label', 'Hint points used');
    if (budget === 0) E.budgetText.replaceChildren('Coach off for this attempt');
    else E.budgetText.replaceChildren(h('b', {}, String(left)), ` of ${plural(budget, 'point')} left`);
    for (const b of E.levelBtns) b.disabled = AI.cost(Number(b.dataset.level)) > left;
    const cost = AI.cost(S.level);
    const blocked = cost > left;
    E.costHint.textContent = budget === 0 ? 'You set 0 hints for this attempt' : blocked ? (left > 0 ? `Not enough points for ${lv(S.level).name}` : 'Hint budget used up') : `This hint costs ${plural(cost, 'point')}`;
    E.costHint.style.color = blocked ? 'var(--red)' : '';
    E.askBtn.disabled = S.chatBusy || blocked;
    E.q.placeholder = !ready ? 'Set up the AI coach to ask for hints' : budget === 0 ? 'Coach is off for this attempt' : `Ask for a ${lv(S.level).name.toLowerCase()} hint…`;
    if (blocked && left > 0) { const best = S.levels.filter((l) => AI.cost(l.n) <= left).pop(); if (best && best.n !== S.level) setLevel(best.n); }
  }

  function clearChat() {
    try { sessionStorage.removeItem(chatKey()); } catch { /* blocked */ }
    renderChat();
  }

  function renderChat(pending = false) {
    const E = S.els;
    const msgs = getChat();
    if (!msgs.length && !pending) {
      if (!AI.ready()) {
        E.chat.replaceChildren(h('div', { class: 'coach-empty' },
          h('div', { class: 'ei' }, icon('key', 'lg')),
          h('h3', {}, 'Set up your AI coach'),
          h('p', {}, 'Add an API key from the provider you like. It stays in this browser and is only sent through to that provider.'),
          h('button', { class: 'btn primary', type: 'button', onclick: openSettings }, icon('sparkles', 'sm'), 'Open AI settings'),
          h('p', { class: 'tiny faint' }, 'The coach gives hints, never the fix. Each hint costs a few points of your independence score.')));
        return;
      }
      const ideas = S.c.coach_mode === 'hard'
        ? ['What does this error message mean?', 'How do I write a list comprehension?', 'Which file should I open for the first ticket?']
        : ['Where should I start?', 'What does the first failing test check?', 'Explain the error in my last test run', 'Which ticket is the easiest to fix first?'];
      E.chat.replaceChildren(h('div', { class: 'coach-empty' },
        h('div', { class: 'ei' }, icon('message', 'lg')),
        h('h3', {}, 'Stuck? Ask for a hint'),
        h('p', {}, S.c.coach_mode === 'hard'
          ? 'Hard mode: the coach only helps with syntax and error messages, and at most which file to open.'
          : 'The coach gives hints, never the fix. Start with a Nudge, and run the tests first so it can see what fails.'),
        h('div', { class: 'suggest' }, ideas.map((q) => h('button', { type: 'button', onclick: () => { E.q.value = q; autoGrow(); E.q.focus(); } }, q)))));
      return;
    }
    E.chat.replaceChildren(...msgs.map((m) => {
      if (m.role === 'system') return h('div', { class: 'msg system', role: 'alert' }, icon('alert', 'sm'), h('div', {}, m.content));
      if (m.role === 'user') {
        const mm = m.content.match(/^\[(Nudge|Locate|Explain|Syntax|File)\] ([\s\S]*)$/);
        return h('div', { class: 'msg user' }, mm ? h('span', { class: 'lvl' }, mm[1]) : null, mm ? mm[2] : m.content);
      }
      const el = h('div', { class: 'msg assistant' });
      el.innerHTML = renderMarkdown(m.content);    // escaped inside renderMarkdown
      return el;
    }), pending ? h('div', { class: 'typing', 'aria-label': 'Coach is thinking' }, h('i'), h('i'), h('i')) : null);
    E.chat.scrollTop = E.chat.scrollHeight;
  }

  async function ask() {
    if (!S || S.chatBusy) return;
    const E = S.els;
    const q = E.q.value.trim();
    if (!AI.ready()) { openSettings(); return; }
    if (!q) { E.q.focus(); return; }
    const used = S.c.hint_points_used || 0;
    const budget = S.c.hint_budget ?? AI.hintBudget;
    if (used + AI.cost(S.level) > budget) { toast('Not enough hint points left for this level. Reset with a fresh attempt to get them back.', { kind: 'warn' }); return; }
    const s = AI.settings;
    const history = getChat().filter((m) => m.role !== 'system');
    const msgs = getChat();
    msgs.push({ role: 'user', content: `[${lv(S.level).name}] ${q}` });
    setChat(msgs);
    E.q.value = ''; autoGrow();
    S.chatBusy = true;
    renderChat(true); renderCoachState();
    const cid = S.c.id;
    const t = activeTab();
    try {
      const r = await api('POST', '/ai/chat', {
        provider: s.provider, model: s.model, base_url: s.base_url, api_key: AI.key,
        challenge_id: cid, level: S.level, question: q, history,
        share_file: E.share.checked, open_path: t ? t.path : null,
      });
      msgs.push({ role: 'assistant', content: r.reply });
      if (S && S.c.id === cid) { S.c.hint_points_used = r.hint_points_used; if (r.hint_budget != null) S.c.hint_budget = r.hint_budget; }
    } catch (e) {
      if (e.auth) return;
      const d = describeError(e);
      msgs.push({ role: 'system', content: `${d.title}: ${d.message}` });
    } finally {
      if (S && S.c.id === cid) {
        setChat(msgs);
        S.chatBusy = false;
        renderChat(); renderCoachState();
      }
    }
  }

  function onAiChange() {
    if (!S) return;
    renderCoachState();
    if (!getChat().length) renderChat();
  }

  return { open, teardown, active, hasDirty, saveAll, discardAll, onAiChange };
})();
