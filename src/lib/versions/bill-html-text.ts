// PURE: turns a capitol.hawaii.gov bill document (a Word HTML export) into plain
// text that KEEPS Hawaiʻi's amendment marks, for the AI bill summary.
//
// The scraper's bill_versions.original_text drops formatting, so the model saw
// "[Stadium] Halawa" and could not tell that "Halawa" is new wording. Here
// underlined wording (Hawaiʻi's insertion mark) becomes <ins>…</ins> and
// struck wording (its deletion mark, always inside [brackets]) becomes
// <del>…</del>, e.g. "[<del>Stadium</del>] <ins>Halawa</ins>".
//
// A small tokenizer rather than a DOM: these documents are 1.4–1.9 MB of
// regular Word markup, and this module must stay DB- and DOM-free.

/** Elements whose whole content is page machinery, never bill text. */
const SKIPPED_ELEMENTS = /<(head|style|script|xml|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

/** Elements that end a line of text. */
const BLOCK_TAGS = new Set([
  'p', 'div', 'br', 'tr', 'li', 'table', 'blockquote',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
]);

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  sect: '§', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’',
  ldquo: '“', rdquo: '”', hellip: '…', bull: '•', middot: '·',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X'
        ? parseInt(body.slice(2), 16)
        : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

interface Segment {
  text: string;
  ins: boolean;
  del: boolean;
}

function render(segments: Segment[]): string {
  let out = '';
  let ins = false;
  let del = false;
  const close = () => {
    if (del) out += '</del>';
    if (ins) out += '</ins>';
    ins = del = false;
  };

  for (const seg of segments) {
    if (seg.text === '\n') {
      // An insertion that spans paragraphs is closed and reopened per line, so
      // every line reads on its own.
      close();
      out += '\n';
      continue;
    }
    // Whitespace between two marked runs must not split them into two marks.
    if (seg.text.trim() === '') {
      out += seg.text;
      continue;
    }
    if (seg.ins !== ins || seg.del !== del) {
      close();
      if (seg.ins) out += '<ins>';
      if (seg.del) out += '<del>';
      ins = seg.ins;
      del = seg.del;
    }
    out += seg.text;
  }
  close();
  return out;
}

function tidy(text: string): string {
  let out = text;
  for (const tag of ['ins', 'del']) {
    // Keep spaces outside the marks: "<ins> Halawa </ins>" -> " <ins>Halawa</ins> ".
    out = out
      .replace(new RegExp(`<${tag}>([ \\t]+)`, 'g'), `$1<${tag}>`)
      .replace(new RegExp(`([ \\t]+)</${tag}>`, 'g'), `</${tag}>$1`)
      .replace(new RegExp(`<${tag}></${tag}>`, 'g'), '');
  }
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Plain text of a bill document with <ins>/<del> around underlined/struck
 * wording. Returns '' when the document holds no text.
 */
export function billHtmlToMarkedText(html: string): string {
  const source = html.replace(/<!--[\s\S]*?-->/g, '').replace(SKIPPED_ELEMENTS, '');

  const segments: Segment[] = [];
  let underline = 0;
  let strike = 0;

  const token = /<(\/?)([a-zA-Z][\w:.-]*)[^>]*>|<![^>]*>|([^<]+)|</g;
  let match: RegExpExecArray | null;
  while ((match = token.exec(source)) !== null) {
    const [whole, slash, rawName, text] = match;
    if (text !== undefined) {
      // Word wraps long paragraphs with hard newlines; they are not line breaks.
      const clean = decodeEntities(text).replace(/\s+/g, ' ');
      if (clean) segments.push({ text: clean, ins: underline > 0, del: strike > 0 });
      continue;
    }
    if (!rawName) {
      // "<![if ...]>" directives or a stray "<": no text either way.
      if (whole === '<') segments.push({ text: '<', ins: underline > 0, del: strike > 0 });
      continue;
    }
    const name = rawName.toLowerCase();
    const closing = slash === '/';
    const selfClosing = whole.endsWith('/>');
    if (name === 'u' || name === 'ins') {
      if (!selfClosing) underline = Math.max(0, underline + (closing ? -1 : 1));
    } else if (name === 's' || name === 'strike' || name === 'del') {
      if (!selfClosing) strike = Math.max(0, strike + (closing ? -1 : 1));
    } else if (BLOCK_TAGS.has(name) && (closing || name === 'br')) {
      segments.push({ text: '\n', ins: false, del: false });
    } else if (name === 'td' && closing) {
      segments.push({ text: ' ', ins: false, del: false });
    }
  }

  return tidy(render(segments));
}
