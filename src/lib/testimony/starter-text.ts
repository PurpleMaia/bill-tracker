// ==============================================
// TESTIMONY STARTER TEXT — opening lines for a brand-new testimony
// ==============================================
// A fresh testimony opens like a letter ("Aloha,") with a short introduction built from the header
// fields (name, position) and the bill, plus a prompt to explain why it
// matters. While the writer hasn't changed it, the page rebuilds it as the
// header fields change; once they edit it, it's theirs.

import type { TestimonyPosition } from '@/types/testimony';
import { tiptapPlainText } from '@/lib/testimony/tiptap-text';

export interface StarterInput {
  authorName: string;
  position: TestimonyPosition;
  billNumber: string;
  billTitle?: string | null;
}

/** Letter-style greeting that opens the testimony. */
export const STARTER_GREETING = 'Aloha,';

/** Stands in the intro until the writer gives a name. */
export const STARTER_NAME_PLACEHOLDER = '[your name]';

/** The closing prompt the writer is meant to finish. */
export const STARTER_PROMPT = 'This matters because ...';

const STANCE: Record<TestimonyPosition, string> = {
  support: 'I am in support of',
  oppose: 'I am in opposition to',
  support_with_amendments: 'I am in support, with amendments, of',
  comments: 'I am offering comments on',
};

/** "HB 123, Relating to Food Security" — the title without its trailing period. */
function billName(billNumber: string, billTitle?: string | null): string {
  const title = (billTitle ?? '').trim().replace(/\.+$/, '');
  return title ? `${billNumber}, ${title}` : billNumber;
}

/** The opening sentence, e.g. "My name is Jane Doe. I am in support of HB 123, Relating to Food." */
export function starterIntro({ authorName, position, billNumber, billTitle }: StarterInput): string {
  const name = authorName.trim() || STARTER_NAME_PLACEHOLDER;
  return `My name is ${name}. ${STANCE[position]} ${billName(billNumber, billTitle)}.`;
}

/** Tiptap document: the greeting, the intro, then the "This matters because ..." prompt. */
export function starterDoc(input: StarterInput): { type: 'doc'; content: unknown[] } {
  const paragraph = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  return { type: 'doc', content: [paragraph(STARTER_GREETING), paragraph(starterIntro(input)), paragraph(STARTER_PROMPT)] };
}

/** Whether a document still reads exactly as the starter text for these inputs. */
export function isUntouchedStarter(doc: unknown, input: StarterInput): boolean {
  return tiptapPlainText(doc).trim() === tiptapPlainText(starterDoc(input)).trim();
}
