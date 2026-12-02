/* Turns pasted text into list items, so pasting a whole list into the
   first "Add item" field makes one item per line — the way iPhone
   Reminders does it.

   Understands what lists usually look like when copied from Notes, a
   doc, a website or ChatGPT:
     - one item per line (blank lines are skipped)
     - bullets: - * • · ▪ ◦ – —   numbers: 1.  1)  a)
     - checkboxes: [ ] [x] ☐ ☑ ✓ ✔  ([x] / ☑ / ✓ / ✔ come in ticked)
     - a single line with bullets inline ("• Milk • Eggs • Bread")
   Returns [] when the paste is a single plain line, so normal pasting
   (a URL, one word) is left alone. */
/* a number or letter marker needs a space after it, so "1.5L milk" or
   "2.5kg potatoes" keep their quantity */
const BULLET = /^\s*(?:[-*•·▪◦–—]|\d{1,3}[.)](?=\s)|[a-z][.)](?=\s))\s*/i;
const BOX = /^\s*(?:\[( |x|X|✓|✔)?\]|☐|☑|✅|✓|✔)\s*/;

export function cleanListLine(line) {
  let s = String(line || "");
  let done = false;
  for (let k = 0; k < 2; k++) {
    s = s.replace(BULLET, "");
    s = s.replace(BOX, (m, inner) => { if (/[xX✓✔]/.test(inner || "") || /[☑✅✓✔]/.test(m)) done = true; return ""; });
  }
  return { text: s.trim(), done };
}

export function splitPastedList(text) {
  const raw = String(text || "").replace(/\r\n?/g, "\n");
  let lines = raw.split("\n");
  if (lines.filter((l) => l.trim()).length < 2) {
    /* one line with inline bullets: "• Milk • Eggs • Bread" */
    const parts = raw.split(/\s+[•·▪◦]\s+|^\s*[•·▪◦]\s*/).filter((p) => p.trim());
    if (parts.length < 2) return [];
    lines = parts;
  }
  return lines.map(cleanListLine).filter((it) => it.text);
}
