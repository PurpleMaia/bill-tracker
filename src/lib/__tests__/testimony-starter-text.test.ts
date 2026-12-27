import { describe, it, expect } from 'vitest';
import { isUntouchedStarter, starterDoc, starterIntro, STARTER_GREETING, STARTER_PROMPT } from '../testimony/starter-text';
import { tiptapPlainText } from '../testimony/tiptap-text';

const base = { authorName: 'Jane Doe', billNumber: 'HB 123', billTitle: 'RELATING TO FOOD SECURITY.' };

describe('starterIntro', () => {
  it('names the writer, their position, and the bill', () => {
    expect(starterIntro({ ...base, position: 'support' })).toBe(
      'My name is Jane Doe. I am in support of HB 123, RELATING TO FOOD SECURITY.',
    );
  });
  it('phrases each position', () => {
    expect(starterIntro({ ...base, position: 'oppose' })).toContain('I am in opposition to HB 123');
    expect(starterIntro({ ...base, position: 'comments' })).toContain('I am offering comments on HB 123');
    expect(starterIntro({ ...base, position: 'support_with_amendments' })).toContain('I am in support, with amendments, of HB 123');
  });
  it('falls back to a placeholder name and the bare bill number', () => {
    expect(starterIntro({ authorName: '  ', position: 'support', billNumber: 'SB 9', billTitle: null })).toBe(
      'My name is [your name]. I am in support of SB 9.',
    );
  });
});

describe('starterDoc', () => {
  it('opens with Aloha, then the intro, then the prompt', () => {
    const text = tiptapPlainText(starterDoc({ ...base, position: 'support' }));
    expect(text.startsWith(`${STARTER_GREETING}\n\nMy name is Jane Doe.`)).toBe(true);
    expect(text.endsWith(STARTER_PROMPT)).toBe(true);
  });
});

describe('isUntouchedStarter', () => {
  const input = { ...base, position: 'support' as const };
  it('is true for the starter itself', () => {
    expect(isUntouchedStarter(starterDoc(input), input)).toBe(true);
  });
  it('is false once the writer edits it or changes a header field', () => {
    const edited = starterDoc(input);
    (edited.content[2] as { content: { text: string }[] }).content[0].text = 'This matters because my farm depends on it.';
    expect(isUntouchedStarter(edited, input)).toBe(false);
    expect(isUntouchedStarter(starterDoc(input), { ...input, position: 'oppose' })).toBe(false);
  });
});
