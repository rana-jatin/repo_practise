'use strict';
/* Small, fast, dependency-free syntax highlighter for the RepoPractise editor.
   One combined regex per language, a single pass over the text, output is escaped HTML. */
(function () {
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
  const esc = (s) => s.replace(/[&<>]/g, (c) => ESC[c]);
  const words = (list) => `\\b(?:${list.split(' ').join('|')})\\b`;

  const STR_DQ = String.raw`"(?:\\.|[^"\\\n])*"?`;
  const STR_SQ = String.raw`'(?:\\.|[^'\\\n])*'?`;
  const NUM = String.raw`\b(?:0[xXoObB][\da-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?[jJnLl]?)\b`;
  const C_BLOCK = String.raw`\/\*[\s\S]*?(?:\*\/|$)`;

  const JS_KW = 'break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return switch throw try typeof var void while with yield async await static get set';
  const TS_KW = JS_KW + ' interface type enum implements private public protected readonly as keyof declare namespace abstract is infer satisfies';

  function jsRules(ts) {
    const r = [
      ['com', String.raw`\/\/[^\n]*|` + C_BLOCK],
      ['str', String.raw`\`(?:\\[\s\S]|[^\`\\])*\`?|` + STR_DQ + '|' + STR_SQ],
      ['kw', words(ts ? TS_KW : JS_KW)],
      ['const', words('true false null undefined NaN Infinity')],
      ['var', words('this super')],
    ];
    if (ts) r.push(['type', words('string number boolean any unknown never void object bigint symbol')]);
    r.push(
      ['num', NUM],
      ['def', String.raw`(?<=\b(?:function\*?|class|interface|type|enum)\s+)[A-Za-z_$][\w$]*`],
      ['fn', String.raw`(?<![\w$])[A-Za-z_$][\w$]*(?=\s*\()`],
      ['type', String.raw`(?<![\w$.])[A-Z][\w$]*`],
      ['op', String.raw`=>|[=!]==?|&&|\|\||\?\?|\.\.\.`],
    );
    return r;
  }

  const LANGS = {
    python: [
      ['com', '#[^\\n]*'],
      ['str', String.raw`[rRbBuUfF]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$))`],
      ['str', '[rRbBuUfF]{0,2}(?:' + STR_DQ + '|' + STR_SQ + ')'],
      ['dec', String.raw`@[A-Za-z_][\w.]*`],
      ['kw', words('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case')],
      ['const', words('True False None')],
      ['var', words('self cls')],
      ['bi', words('print len range int str float list dict set tuple bool bytes isinstance issubclass super open enumerate zip map filter sorted reversed sum min max abs round any all repr type getattr setattr hasattr iter next id hash format object property staticmethod classmethod Exception ValueError TypeError KeyError IndexError RuntimeError AttributeError NotImplementedError StopIteration ZeroDivisionError')],
      ['num', NUM],
      ['def', String.raw`(?<=\b(?:def|class)\s+)[A-Za-z_]\w*`],
      ['fn', String.raw`\b[A-Za-z_]\w*(?=\s*\()`],
      ['type', String.raw`(?<![\w.])[A-Z][A-Za-z0-9_]*`],
    ],
    js: jsRules(false),
    ts: jsRules(true),
    json: [
      ['prop', STR_DQ.replace(/\?$/, '') + String.raw`(?=\s*:)`],
      ['str', STR_DQ],
      ['const', words('true false null')],
      ['num', String.raw`-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b`],
    ],
    sql: [
      ['com', '--[^\\n]*|' + C_BLOCK],
      ['str', String.raw`'(?:''|[^'])*'?`],
      ['prop', String.raw`"[^"\n]*"|\`[^\`\n]*\``],
      ['kw', words('select from where and or not insert into values update set delete create table drop alter add column primary key foreign references index unique on join left right inner outer full cross natural using group by order having limit offset as distinct union all exists in is null like ilike between case when then else end asc desc default check constraint if begin commit rollback transaction with recursive returning view trigger autoincrement integer int text real varchar char boolean date timestamp numeric decimal float blob pragma')],
      ['fn', String.raw`\b[A-Za-z_]\w*(?=\s*\()`],
      ['num', String.raw`\b\d+(?:\.\d+)?\b`],
      ['op', String.raw`[<>!=]=?|<>|\|\|`],
    ],
    html: [
      ['com', String.raw`<!--[\s\S]*?(?:-->|$)`],
      ['kw', String.raw`<![A-Za-z][^>]*>`],
      ['tagblock', String.raw`<\/?[A-Za-z][\w:-]*(?:[^>"']|"[^"]*"|'[^']*')*>?`],
      ['num', String.raw`&[#\w]+;`],
    ],
    css: [
      ['com', C_BLOCK],
      ['str', STR_DQ + '|' + STR_SQ],
      ['kw', String.raw`@[\w-]+|!important`],
      ['num', String.raw`#[\da-fA-F]{3,8}\b|-?(?:\d*\.)?\d+(?:px|em|rem|%|vh|vw|vmin|vmax|s|ms|deg|fr|ch|dvh)?\b`],
      ['prop', String.raw`(?<![\w-])-{0,2}[a-zA-Z][\w-]*(?=\s*:[^;{}]*[;}])`],
      ['fn', String.raw`[.#][A-Za-z_-][\w-]*|::?[\w-]+`],
      ['type', String.raw`(?<![\w-])[a-z][\w-]*(?=\s*\()`],
    ],
    md: [
      ['str', '^```[\\s\\S]*?(?:^```[^\\n]*|(?![\\s\\S]))'],
      ['kw', '^#{1,6}[ \\t].*$'],
      ['com', '^>.*$'],
      ['op', '^[ \\t]*(?:[-*+]|\\d+\\.)(?=[ \\t])'],
      ['str', '`[^`\\n]+`'],
      ['bold', '\\*\\*[^*\\n]+\\*\\*|__[^_\\n]+__'],
      ['fn', '\\[[^\\]\\n]*\\]\\([^)\\n]*\\)'],
    ],
    conf: [
      ['com', '(?:^|(?<=\\s))[#;][^\\n]*'],
      ['kw', '^[ \\t]*\\[[^\\]\\n]*\\]'],
      ['prop', '^[ \\t]*-?[ \\t]*[\\w.$-]+(?=[ \\t]*[=:])'],
      ['str', STR_DQ + '|' + STR_SQ],
      ['const', words('true false yes no on off null none True False')],
      ['num', String.raw`\b\d+(?:\.\d+)*\b`],
    ],
  };
  const FLAGS = { sql: 'gi', md: 'gm', conf: 'gm' };

  const COMPILED = {};
  function compile(lang) {
    if (COMPILED[lang]) return COMPILED[lang];
    const rules = LANGS[lang];
    const re = new RegExp(rules.map((r) => `(${r[1]})`).join('|'), FLAGS[lang] || 'g');
    COMPILED[lang] = { re, classes: rules.map((r) => r[0]) };
    return COMPILED[lang];
  }

  function tagBlock(s) {
    const m = s.match(/^(<\/?)([\w:-]+)([\s\S]*?)(\/?>)?$/);
    if (!m) return esc(s);
    const attrs = m[3].replace(/("[^"]*"|'[^']*')|([^\s=]+)|([\s\S])/g, (all, q, name, other) => {
      if (q) return `<span class="tk-str">${esc(q)}</span>`;
      if (name) return `<span class="tk-prop">${esc(name)}</span>`;
      return esc(other);
    });
    return `<span class="tk-tag">${esc(m[1] + m[2])}</span>${attrs}${m[4] ? `<span class="tk-tag">${esc(m[4])}</span>` : ''}`;
  }

  function highlight(text, lang) {
    if (!lang || !LANGS[lang]) return esc(text);
    const { re, classes } = compile(lang);
    re.lastIndex = 0;
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m[0] === '') { re.lastIndex++; continue; }
      let k = 1;
      while (m[k] === undefined) k++;
      const cls = classes[k - 1];
      out += esc(text.slice(last, m.index));
      out += cls === 'tagblock' ? tagBlock(m[0]) : `<span class="tk-${cls}">${esc(m[0])}</span>`;
      last = re.lastIndex;
    }
    return out + esc(text.slice(last));
  }

  const EXT = {
    py: 'python', pyi: 'python', js: 'js', mjs: 'js', cjs: 'js', jsx: 'js', ts: 'ts', tsx: 'ts', mts: 'ts', cts: 'ts',
    json: 'json', sql: 'sql', html: 'html', htm: 'html', css: 'css', md: 'md', markdown: 'md',
    toml: 'conf', ini: 'conf', cfg: 'conf', yml: 'conf', yaml: 'conf', env: 'conf',
  };
  const LABEL = {
    python: 'Python', js: 'JavaScript', ts: 'TypeScript', json: 'JSON', sql: 'SQL', html: 'HTML', css: 'CSS',
    md: 'Markdown', conf: 'Config',
  };
  const COMMENT = { python: '#', js: '//', ts: '//', sql: '--', conf: '#', css: null, html: null, json: null, md: null };

  function langFor(path) {
    const name = String(path || '').split('/').pop();
    const dot = name.lastIndexOf('.');
    if (dot <= 0) return name.startsWith('.') ? 'conf' : null;
    return EXT[name.slice(dot + 1).toLowerCase()] || null;
  }

  window.RPHighlight = {
    highlight,
    langFor,
    label: (lang) => LABEL[lang] || 'Plain text',
    comment: (lang) => COMMENT[lang] || null,
    escape: esc,
  };
}());
