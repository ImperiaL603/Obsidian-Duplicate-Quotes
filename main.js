// Duplicate Quotes: marks repeated quotes in index.md while you write.
// It only reads the note; it never changes your text.
const { Plugin, Notice, editorInfoField } = require('obsidian');
const { ViewPlugin, Decoration } = require('@codemirror/view');
const { RangeSetBuilder, StateEffect } = require('@codemirror/state');

const FILE = 'index.md';   // the note to check
const PAUSE = 1200;        // milliseconds after you stop typing

// The same rules the website uses: a quote is a ">" line or a bullet
const MARKED = /^\s*(?:(?:>\s*)+(?:[-*+]\s+|\d+\.\s+)?|[-*+]\s+|\d+\.\s+)/;

function readQuotes(text) {
  // Blank out front matter and comments but keep line numbers
  const blank = (part) => part.replace(/[^\n]/g, '');
  const body = text.replace(/\r/g, '')
    .replace(/^\uFEFF?---\n[\s\S]*?\n---\n/, blank)
    .replace(/<!--[\s\S]*?-->|%%[\s\S]*?%%/g, blank);
  const quotes = [];
  body.split('\n').forEach((line, i) => {
    if (!MARKED.test(line)) return;
    const shown = line.replace(MARKED, '')
      .replace(/^\[![a-z]+\][+-]?\s*/i, '')
      .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/(\*\*|__|==|~~)(.*?)\1/g, '$2')
      .replace(/\*([^*]+)\*/g, '$1')
      .trim();
    const simple = shown.toLowerCase().normalize('NFKD')
      .replace(/[\u0300-\u036f'\u2018\u2019]/g, '');
    const words = simple.match(/[\p{L}\p{M}\p{N}]+/gu);
    if (words) quotes.push({ line: i + 1, shown, key: words.join(''), words: new Set(words) });
  });
  return quotes;
}

// Number of single-letter edits between two strings
function edits(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

// 'exact', 'near' or null
function compare(a, b) {
  if (a.key === b.key) return 'exact';
  let shared = 0;
  for (const w of a.words) if (b.words.has(w)) shared++;
  const overlap = shared / (a.words.size + b.words.size - shared);
  const smaller = Math.min(a.words.size, b.words.size);
  if (overlap >= 0.75) return 'near';                       // almost the same words
  if (smaller >= 4 && shared / smaller >= 0.85) return 'near'; // one sits inside the other
  const longest = Math.max(a.key.length, b.key.length);
  if (Math.abs(a.key.length - b.key.length) > longest * 0.15) return null;
  return edits(a.key, b.key) <= longest * 0.15 ? 'near' : null; // typos
}

function findPairs(text) {
  const quotes = readQuotes(text);
  const pairs = [];
  for (let i = 0; i < quotes.length; i++) {
    for (let j = i + 1; j < quotes.length; j++) {
      const kind = compare(quotes[i], quotes[j]);
      if (kind) pairs.push({ kind, a: quotes[i], b: quotes[j] });
    }
  }
  return pairs;
}

const refresh = StateEffect.define();

function checker() {
  const told = new Set();   // pairs already announced
  return ViewPlugin.fromClass(class {
    constructor(view) {
      this.view = view;
      this.marks = Decoration.none;
      this.schedule(100);
    }

    update(u) {
      const fileChanged = u.startState.field(editorInfoField, false)?.file
        !== u.state.field(editorInfoField, false)?.file;
      if (u.docChanged || fileChanged) {
        this.marks = fileChanged ? Decoration.none : this.marks.map(u.changes);
        this.schedule(PAUSE);
      }
    }

    schedule(wait) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.check(), wait);
    }

    check() {
      const file = this.view.state.field(editorInfoField, false)?.file;
      const pairs = file && file.name === FILE ? findPairs(this.view.state.doc.toString()) : [];

      const notes = new Map();   // line number -> hover text
      for (const { a, b } of pairs) {
        for (const [here, other] of [[a, b], [b, a]]) {
          const text = 'Also on line ' + other.line + ': ' + other.shown;
          notes.set(here.line, notes.has(here.line) ? notes.get(here.line) + '\n' + text : text);
        }
      }
      const builder = new RangeSetBuilder();
      [...notes.keys()].sort((x, y) => x - y).forEach((n) => {
        const at = this.view.state.doc.line(n).from;
        builder.add(at, at, Decoration.line({ attributes: {
          class: 'duplicate-quote',
          style: 'background-color: rgba(255, 90, 90, 0.22);',
          title: notes.get(n),
        } }));
      });
      this.marks = builder.finish();
      this.view.dispatch({ effects: refresh.of(null) });

      const fresh = pairs.filter((p) => !told.has(p.a.key + '|' + p.b.key));
      fresh.forEach((p) => told.add(p.a.key + '|' + p.b.key));
      fresh.slice(0, 3).forEach((p) => new Notice(
        (p.kind === 'exact' ? 'Duplicate quote' : 'Very similar quote') +
        '\n\nLine ' + p.a.line + ': ' + p.a.shown +
        '\n\nLine ' + p.b.line + ': ' + p.b.shown, 10000));
      if (fresh.length > 3) new Notice((fresh.length - 3) + ' more matches are highlighted.', 10000);
    }

    destroy() { clearTimeout(this.timer); }
  }, { decorations: (v) => v.marks });
}

module.exports = class DuplicateQuotes extends Plugin {
  onload() {
    this.registerEditorExtension(checker());
  }
};
