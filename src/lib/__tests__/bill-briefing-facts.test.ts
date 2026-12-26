import { describe, it, expect } from 'vitest';
import { deriveBriefingFacts, parseActNumber } from '../bills/bill-briefing-facts';
import type { BillDetails, BillVersion } from '@/types/legislation';

const ver = (label: string): BillVersion => ({
  id: label, label, htmlLink: `https://x/${label}.htm`, pdfLink: null,
  originalText: 'text', aiSummary: null, createdAt: null,
  summaryGeneratedAt: null,
});

const baseBill = (over: Partial<BillDetails> = {}): BillDetails => ({
  id: 'b1', bill_number: 'HB1334', bill_title: 'T', nickname: null,
  bill_url: '', year: 2026, current_bill_status: 'scheduled1',
  current_status_string: '', description: 'A food bill.', archived: false,
  dead: false, committee_assignment: 'AGR, FIN', introducer: 'X',
  latest_update: null, food_related: true, created_at: null, updated_at: null,
  updates: [], versions: [ver('HB1334'), ver('HB1334_HD1')], reports: [],
  ...over,
});

describe('deriveBriefingFacts', () => {
  it('leads with a Contact the Governor step (both forms) at the Governor stages', () => {
    for (const status of ['transmittedGovernor', 'vetoList'] as const) {
      const f = deriveBriefingFacts(baseBill({ current_bill_status: status }), '2026-05-15');
      expect(f.nextSteps[0].text).toBe('Contact the Governor by either');
      expect(f.nextSteps[0].action).toBe('contact');
      expect(f.nextSteps[0].links?.map((l) => l.href)).toEqual([
        'https://governor.hawaii.gov/comments-on-legislation/',
        'https://governor.hawaii.gov/contact-us/contact-the-governor/',
      ]);
      // Committee chairs are done with the bill — no hearing-request step.
      expect(f.nextSteps.some((s) => s.text.includes('committee chairs'))).toBe(false);
    }
  });

  it('switches to an override step after a final veto', () => {
    const f = deriveBriefingFacts(
      baseBill({
        current_bill_status: 'vetoList',
        updates: [{ id: 'u1', chamber: 'S', date: '2026-07-15', statustext: 'Vetoed (Gov. Msg. No. 1369).' }],
      }),
      '2026-07-16',
    );
    expect(f.nextSteps[0]).toEqual({ text: "Urge legislators to override the Governor's veto.", action: 'contact' });
    expect(f.nextSteps.some((s) => s.links)).toBe(false);
    expect(f.nextSteps.some((s) => s.text.includes('committee chairs'))).toBe(false);
  });

  it('offers no Governor step for a dead or signed bill', () => {
    const dead = deriveBriefingFacts(baseBill({ current_bill_status: 'vetoList', dead: true }), '2026-05-15');
    expect(dead.nextSteps.some((s) => s.links)).toBe(false);
    // …nor a hearing request — the committees are done with it either way.
    expect(dead.nextSteps.some((s) => s.text.includes('committee chairs'))).toBe(false);
    const signed = deriveBriefingFacts(baseBill({ current_bill_status: 'governorSigns' }), '2026-05-15');
    expect(signed.nextSteps.some((s) => s.links)).toBe(false);
  });

  it('marks testimony open early in session and picks the latest version', () => {
    const f = deriveBriefingFacts(baseBill(), '2026-02-01');
    expect(f.testimony.open).toBe(true);
    expect(f.latestVersionLabel).toBe('HB1334_HD1');
    expect(f.committeeCodes).toEqual(['AGR', 'FIN']);
    expect(f.committeeReferrals).toEqual(['AGR', 'FIN']);
    // testimony open → a testimony next-step is offered
    expect(f.nextSteps.some((s) => s.action === 'testimony')).toBe(true);
    // two versions → a diff next-step is offered
    expect(f.nextSteps.some((s) => s.action === 'diff')).toBe(true);
  });

  it('keeps a joint referral as one entry in committeeReferrals but flattens committeeCodes', () => {
    const f = deriveBriefingFacts(baseBill({ committee_assignment: 'HHS/AEN, WAM' }), '2026-02-01');
    expect(f.committeeReferrals).toEqual(['HHS/AEN', 'WAM']);
    expect(f.committeeCodes).toEqual(['HHS', 'AEN', 'WAM']);
  });

  it('marks testimony closed and gives a reason for a dead bill', () => {
    const f = deriveBriefingFacts(baseBill({ dead: true }), '2026-02-01');
    expect(f.testimony.open).toBe(false);
    expect(f.testimony.message.length).toBeGreaterThan(0);
    expect(f.nextSteps.some((s) => s.action === 'testimony')).toBe(false);
  });

  it('offers no diff step when there is only one version', () => {
    const f = deriveBriefingFacts(baseBill({ versions: [ver('HB1334')] }), '2026-02-01');
    expect(f.nextSteps.some((s) => s.action === 'diff')).toBe(false);
  });

  it('offers a contact step when the bill has committee assignments', () => {
    const f = deriveBriefingFacts(baseBill(), '2026-02-01');
    expect(f.nextSteps.some((s) => s.action === 'contact')).toBe(true);
  });

  it('offers no contact step when there are no committees', () => {
    const f = deriveBriefingFacts(baseBill({ committee_assignment: undefined }), '2026-02-01');
    expect(f.nextSteps.some((s) => s.action === 'contact')).toBe(false);
  });

  it('at conference with appointed conferees, offers only the urge-conferees step, not the schedule-a-hearing step', () => {
    // A bill in conference still carries its committee referral history, but the
    // actionable ask is to urge the conferees — never to schedule a new hearing.
    const f = deriveBriefingFacts(
      baseBill({
        current_bill_status: 'conferenceScheduled',
        updates: [
          { id: 'u1', chamber: 'H', date: '4/15/2026', statustext: 'House Conferees Appointed: Sayama, Chair.' },
        ],
      }),
      '2026-04-15',
    );
    const contactSteps = f.nextSteps.filter((s) => s.action === 'contact');
    expect(contactSteps).toHaveLength(1);
    expect(contactSteps[0].text.toLowerCase()).toContain('conferee');
    expect(f.nextSteps.some((s) => s.text.toLowerCase().includes('schedule a hearing'))).toBe(false);
  });

  it.each(['introduced', 'scheduled1', 'waiting2', 'crossoverWaiting1', 'passedCommittees'])(
    'a failed bill at %s offers no contact step at all',
    (status) => {
      const f = deriveBriefingFacts(baseBill({ current_bill_status: status, dead: true }), '2026-05-15');
      expect(f.nextSteps.some((s) => s.action === 'contact')).toBe(false);
    },
  );

  it('a failed bill at conference offers no urge-conferees step — they already decided', () => {
    // SB3263 CD1 (2026): conferees agreed, then the Senate failed it on Final Reading.
    const f = deriveBriefingFacts(
      baseBill({
        current_bill_status: 'conferencePassed',
        dead: true,
        updates: [
          { id: 'u1', chamber: 'S', date: '4/22/2026', statustext: 'Senate Conferees Appointed: Kim Chair; DeCoite, Hashimoto, Keohokalole Co-Chairs; DeCorte.' },
          { id: 'u2', chamber: 'S', date: '5/8/2026', statustext: 'Failed to pass Final Reading. Ayes, 11; Noes, 12.' },
        ],
      }),
      '2026-05-15',
    );
    expect(f.conferees.length).toBeGreaterThan(0);
    expect(f.nextSteps.some((s) => s.action === 'contact')).toBe(false);
  });

  it('at conference with no conferees appointed yet, offers no contact step at all', () => {
    // Conference status but no "Conferees Appointed/Added" line parsed yet — there
    // is no one to urge, and the schedule-a-hearing step is still (correctly)
    // suppressed. So the briefing offers no contact next-step at this moment.
    const f = deriveBriefingFacts(
      baseBill({
        current_bill_status: 'conferenceScheduled',
        updates: [{ id: 'u1', chamber: 'H', date: '4/15/2026', statustext: 'The conference committee will be scheduled.' }],
      }),
      '2026-04-15',
    );
    expect(f.nextSteps.some((s) => s.action === 'contact')).toBe(false);
  });

  it('closes testimony once the scheduled hearing has passed', () => {
    // Scheduled bill, well before the session deadline, but the hearing in its
    // latest update was held in the past — testimony can no longer be submitted.
    const bill = baseBill({
      current_bill_status: 'scheduled1',
      latest_update: {
        id: 'u1', chamber: 'H', date: '1/15/2026',
        statustext: 'The committee(s) on AGR has scheduled a public hearing on 01-15-26 9:00AM in room 325.',
      },
    });
    const f = deriveBriefingFacts(bill, '2026-02-01');
    expect(f.testimony.open).toBe(false);
    expect(f.testimony.message.toLowerCase()).toContain('hearing');
    expect(f.nextSteps.some((s) => s.action === 'testimony')).toBe(false);
  });

  it('keeps testimony open when the scheduled hearing is still ahead', () => {
    const bill = baseBill({
      current_bill_status: 'scheduled1',
      latest_update: {
        id: 'u2', chamber: 'H', date: '2/20/2026',
        statustext: 'The committee(s) on AGR has scheduled a public hearing on 02-20-26 9:00AM in room 325.',
      },
    });
    const f = deriveBriefingFacts(bill, '2026-02-01');
    expect(f.testimony.open).toBe(true);
    expect(f.nextSteps.some((s) => s.action === 'testimony')).toBe(true);
  });
});

describe('parseActNumber', () => {
  const u = (date: string, statustext: string) => ({ date, statustext });

  it('reads the Act from the enactment line, dropping leading zeros', () => {
    expect(parseActNumber([u('7/9/2025', 'Act 071, on 07/09/2025 (Gov. Msg. No. 1424).')])).toBe('71');
    expect(parseActNumber([u('5/1/2026', 'Act 12, 05/01/2026 (Gov. Msg. No. 1).')])).toBe('12');
  });

  it('finds the Act even when later notices follow it', () => {
    expect(
      parseActNumber([
        u('6/2/2025', 'Act 071, on 06/02/2025 (Gov. Msg. No. 1171).'),
        u('6/5/2025', 'Received notice of passage on Final Reading in House (Hse. Com. No. 821).'),
      ]),
    ).toBe('71');
  });

  it('prefers the most recent Act line', () => {
    expect(
      parseActNumber([
        u('6/2/2025', 'Act 070, on 06/02/2025 (Gov. Msg. No. 1).'),
        u('7/9/2025', 'Act 310, on 07/09/2025 (Gov. Msg. No. 2).'),
      ]),
    ).toBe('310');
  });

  it('reads the unsigned-law form and ignores a passing mention of another Act', () => {
    expect(parseActNumber([u('7/9/2025', "Became law without the Governor's signature, Act 270, on 07/09/2025.")])).toBe('270');
    expect(parseActNumber([u('3/1/2025', 'Amends Act 123, Session Laws of Hawaii 2024.')])).toBeNull();
    expect(parseActNumber([])).toBeNull();
    expect(parseActNumber(undefined)).toBeNull();
  });
});

describe('enacted standing', () => {
  it('names the Act when one is on record, else falls back to "now law"', () => {
    const withAct = deriveBriefingFacts(
      baseBill({
        current_bill_status: 'governorSigns',
        updates: [{ id: 'u1', chamber: 'H', date: '7/9/2025', statustext: 'Act 071, on 07/09/2025 (Gov. Msg. No. 1424).' }],
      }),
      '2026-07-20',
    );
    expect(withAct.standing).toBe('This bill has passed and is now Act 71.');
    const noAct = deriveBriefingFacts(baseBill({ current_bill_status: 'governorSigns' }), '2026-07-20');
    expect(noAct.standing).toBe('This bill has passed and is now law.');
  });
});

describe('deriveBriefingFacts standing and fiscal', () => {
  it('ends the plain standing sentence with exactly one period and flags fiscal bills', () => {
    const facts = deriveBriefingFacts(
      baseBill({ current_bill_status: 'conferenceAssigned', committee_assignment: 'AGR, FIN', dead: false }),
      '2027-12-01',
    );
    expect(facts.standing).toMatch(/^The bill is in conference/);
    expect(facts.standing).not.toMatch(/\.\.$/);
    expect(facts.standing).not.toMatch(/fiscal bill/);
    expect(facts.fiscal).toBe(true);
  });
});

describe('deriveBriefingFacts sentences', () => {
  const veto = (statustext: string) =>
    deriveBriefingFacts(
      baseBill({ current_bill_status: 'vetoList', updates: [{ id: 'u', statustext, date: '7/1/2026', chamber: 'S' }] as never }),
      '2026-07-20',
    ).standing;
  it('says whether the bill was vetoed or only may be', () => {
    expect(veto('Notice of intent to veto (Gov. Msg. No. 1300).')).toMatch(/^The Governor may veto this bill\. The Legislature/);
    expect(veto('Vetoed (Gov. Msg. No. 1369).')).toMatch(/^The Governor vetoed this bill\. The Legislature/);
  });
  it('explains closed testimony in two whole sentences', () => {
    const facts = deriveBriefingFacts(baseBill({ current_bill_status: 'transmittedGovernor' }), '2026-02-01');
    expect(facts.testimony.message).toBe('Testimony is closed. This bill has moved past public testimony (in conference or later).');
  });
});

describe('contact step wording', () => {
  const contactText = (status: string) =>
    deriveBriefingFacts(baseBill({ current_bill_status: status }), '2026-02-01').nextSteps.find((s) => s.action === 'contact')?.text;

  it('asks for a hearing only while there is none', () => {
    expect(contactText('waiting2')).toBe('Contact the committee chairs to schedule a hearing.');
    expect(contactText('scheduled1')).toBe('Tell the committee chairs where you stand before the hearing.');
  });
});
