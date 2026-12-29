import { describe, expect, it } from 'vitest';
import { buildContactMessage, contactAsk, contactSide, contactSideChoices, type ContactSide } from '@/lib/legislators/contact-ask';
import { NAME_PLACEHOLDER } from '@/lib/legislators/contact-script';
import type { ContactStage } from '@/lib/legislators/contact-stage';
import { toPosition } from '@/lib/testimony/positions';

const STAGES: ContactStage[] = ['hearing', 'conference', 'governor', 'intentToVeto', 'override'];
const message = (stage: ContactStage, side: ContactSide, over = {}) =>
  buildContactMessage({ stage, side, billNumber: 'SB2099', billTitle: 'RELATING TO TARO.', userName: 'Kai Sample', committeeName: 'Senate Health', ...over });

describe('contactSide', () => {
  it('never takes a side for someone who has not', () => {
    for (const stage of STAGES) {
      expect(contactSide(null, stage)).toBeNull();
      expect(contactSide('comments', stage)).toBeNull();
    }
  });
  it('counts support with changes as support once the bill can no longer change', () => {
    expect(contactSide('support_with_amendments', 'hearing')).toBe('support_with_amendments');
    expect(contactSide('support_with_amendments', 'governor')).toBe('support');
  });
});

describe('contactSideChoices', () => {
  it('offers changes only while the bill can still change', () => {
    expect(contactSideChoices('hearing').map((c) => c.value)).toEqual(['support', 'support_with_amendments', 'oppose']);
    expect(contactSideChoices('override').map((c) => c.value)).toEqual(['support', 'oppose']);
  });
});

describe('contactAsk', () => {
  it('is neutral until someone says where they stand', () => {
    for (const stage of STAGES) expect(contactAsk(stage, null)).toMatch(/where you stand$/);
  });
  it('asks opposite things of the Governor', () => {
    expect(contactAsk('governor', 'support')).toBe('Ask the Governor to sign it');
    expect(contactAsk('governor', 'oppose', { bill: 'SB2099' })).toBe('Ask the Governor to veto SB2099');
  });
  it('names the committee when it is known', () => {
    expect(contactAsk('hearing', 'oppose', { committee: 'Senate Health', bill: 'SB2044' })).toBe('Ask Senate Health not to hear SB2044');
  });
});

describe('buildContactMessage', () => {
  it.each(STAGES)('%s: writes a different letter for each side, signed and naming the bill', (stage) => {
    const support = message(stage, 'support');
    const oppose = message(stage, 'oppose');
    expect(support.subject).not.toBe(oppose.subject);
    for (const m of [support, oppose]) {
      expect(m.subject).toContain('SB2099');
      expect(m.body).toContain('SB2099');
      expect(m.body).toContain('Kai Sample');
      expect(m.call).toContain('SB2099');
      expect(`${m.body}${m.call}`).not.toMatch(/undefined|,\.|,,|\.\./);
    }
    expect(oppose.body).toMatch(/concerns|more harm than good/);
    expect(oppose.body).not.toMatch(/real difference|I support/);
  });
  it('leaves room for a name it does not have', () => {
    expect(message('hearing', 'oppose', { userName: undefined }).body).toContain(NAME_PLACEHOLDER);
  });
  it('does not ask for a hearing that is already set', () => {
    for (const side of ['support', 'support_with_amendments', 'oppose'] as const) {
      const m = message('hearing', side, { hearingSet: true });
      expect(m.body).not.toMatch(/request a hearing|scheduled for a hearing/);
      expect(m.subject).toMatch(side === 'oppose' ? /oppose/ : /support/);
    }
  });
});

describe('toPosition', () => {
  it('keeps real positions and turns anything else into none', () => {
    expect(toPosition('oppose')).toBe('oppose');
    expect(toPosition('yes')).toBeNull();
    expect(toPosition(undefined)).toBeNull();
  });
});
