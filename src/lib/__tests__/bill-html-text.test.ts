import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { billHtmlToMarkedText } from '@/lib/versions/bill-html-text';

function fixture(name: string): string {
  const bytes = readFileSync(join(__dirname, 'fixtures', `${name}.htm`));
  return new TextDecoder('windows-1252').decode(bytes);
}

describe('billHtmlToMarkedText', () => {
  it('marks underlined wording as inserted and struck wording as deleted', () => {
    const html =
      '<p class=MsoNormal>The powers of the [<s>stadium</s>] <u>Halawa</u> authority.</p>';
    expect(billHtmlToMarkedText(html)).toBe(
      'The powers of the [<del>stadium</del>] <ins>Halawa</ins> authority.',
    );
  });

  it('keeps one mark across nested spans and the whitespace between runs', () => {
    const html =
      '<p><u><span>stadium</span></u><span> </span><u><span>development</span></u> area</p>';
    expect(billHtmlToMarkedText(html)).toBe('<ins>stadium development</ins> area');
  });

  it('moves spaces outside the marks and drops empty ones', () => {
    expect(billHtmlToMarkedText('<p>the<u> new </u>rule<u> </u>here</p>')).toBe(
      'the <ins>new</ins> rule here',
    );
  });

  it('drops head, style, xml, and comments; breaks lines at paragraphs', () => {
    const html = [
      '<html><head><title>HB1</title><style>p {color:red}</style></head>',
      '<body><!--[if gte mso 9]><xml><o:x>junk</o:x></xml><![endif]-->',
      '<xml>more junk</xml>',
      '<p>SECTION 1.\r\nThe legislature\r\nfinds</p><p>&nbsp;</p><p>&nbsp;</p><p>SECTION 2.</p>',
      '</body></html>',
    ].join('');
    expect(billHtmlToMarkedText(html)).toBe('SECTION 1. The legislature finds\n\nSECTION 2.');
  });

  it('decodes named and numeric entities', () => {
    expect(billHtmlToMarkedText('<p>&quot;a&quot; &amp; &sect;343&#8209;5 &#x2014;</p>')).toBe(
      '"a" & §343‑5 —',
    );
  });

  it('closes an insertion at a paragraph break', () => {
    expect(billHtmlToMarkedText('<u><p>one</p><p>two</p></u>')).toBe(
      '<ins>one</ins>\n<ins>two</ins>',
    );
  });

  it('reads a real bill: keeps sections and finds its amendment marks', () => {
    const text = billHtmlToMarkedText(fixture('HB1494_HD1'));
    expect(text).toMatch(/SECTION 1\./);
    expect(text).toContain('[<del>Stadium</del>] <ins>Halawa redevelopment</ins>');
    expect(text).not.toMatch(/<(?!\/?(ins|del)>)[a-z]/i); // no leftover HTML
    expect(text).not.toMatch(/mso-/);
  });

  it('reads a bill with no marks as plain text', () => {
    const text = billHtmlToMarkedText(fixture('HB235_CD1'));
    expect(text).toMatch(/SECTION 1\./);
    expect(text).not.toContain('<ins>');
    expect(text).not.toContain('<del>');
  });
});
