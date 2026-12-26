# Duplicate Quotes

A small Obsidian plugin that warns you when you write a quote you already have.

It checks the note while you type. After a short pause, matching lines are highlighted and a popup shows both. It only reads the note and never changes your text.

## What counts as a match

- **Exact:** the same text, ignoring capitals, punctuation, spacing and accents
- **Near:** almost the same words, one quote contained in another, or small typos

A quote is a line starting with `>` or a bullet. Near matching is a judgement call: it can flag quotes you mean to keep, and it will not catch the same idea in different words.

## Install

1. Open your vault folder, then `.obsidian` (it is a hidden folder).
2. Create `plugins/duplicate-quotes/`.
3. Copy `main.js` and `manifest.json` into it.
4. Restart Obsidian, open **Settings → Community plugins**, turn community plugins on, and enable **Duplicate Quotes**.

## Settings

There is no settings screen. Edit the top of `main.js`, then restart Obsidian:

| Line | Default | Meaning |
|---|---|---|
| `FILE` | `'index.md'` | Name of the note to check |
| `PAUSE` | `1200` | Milliseconds to wait after you stop typing |

## Licence

[MIT](LICENSE)
