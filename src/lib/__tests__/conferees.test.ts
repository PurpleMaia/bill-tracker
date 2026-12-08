import { describe, it, expect } from 'vitest';
import { parseConferees, sortConfereesByRole, groupConfereesByRole } from '@/lib/testimony/conferees';
import type { StatusLine } from '@/lib/testimony/committees';

/** Convenience: wrap raw status strings as the StatusLine[] the parser reads. */
function lines(...texts: string[]): StatusLine[] {
  return texts.map((statustext) => ({ statustext }));
}

/** Wrap dated [date, text] pairs — the parser sorts by date before parsing. */
function dated(...pairs: [string, string][]): Array<{ date: string; statustext: string }> {
  return pairs.map(([date, statustext]) => ({ date, statustext }));
}

describe('parseConferees', () => {
  it('parses the real capitol format, splitting on ; and , and stripping role markers', () => {
    const result = parseConferees(
      lines('House Conferees Appointed: Sayama, Lee, M. Co-Chairs; Reyes Oda.'),
    );
    // Three people: "Sayama", "Lee, M." (an initialed surname), "Reyes Oda"
    // (multi-word). "Co-Chairs" is a role marker, not a name.
    expect(result).toEqual([
      { surname: 'Sayama', chamber: 'House', isChair: true, role: 'Co-Chair' },
      { surname: 'Lee, M.', chamber: 'House', isChair: true, role: 'Co-Chair' },
      { surname: 'Reyes Oda', chamber: 'House', isChair: false, role: 'Conferee' },
    ]);
  });

  it('parses both chambers when both appear', () => {
    const result = parseConferees(
      lines(
        'House Conferees Appointed: Sayama, Co-Chair; Reyes Oda.',
        'Senate Conferees Appointed: Keohokalole, Chair; Fevella.',
      ),
    );
    expect(result).toEqual([
      { surname: 'Sayama', chamber: 'House', isChair: true, role: 'Co-Chair' },
      { surname: 'Reyes Oda', chamber: 'House', isChair: false, role: 'Conferee' },
      { surname: 'Keohokalole', chamber: 'Senate', isChair: true, role: 'Chair' },
      { surname: 'Fevella', chamber: 'Senate', isChair: false, role: 'Conferee' },
    ]);
  });

  it('supersedes an earlier appointment with a later re-appointment for the same chamber', () => {
    const result = parseConferees(
      lines(
        'House Conferees Appointed: Sayama, Chair; Oldmember.',
        'Some unrelated status line.',
        'House Conferees Appointed: Sayama, Chair; Newmember.',
      ),
    );
    expect(result).toEqual([
      { surname: 'Sayama', chamber: 'House', isChair: true, role: 'Chair' },
      { surname: 'Newmember', chamber: 'House', isChair: false, role: 'Conferee' },
    ]);
  });

  it('marks only the members preceding a Chair/Co-Chair marker as chairs', () => {
    // "A, B Co-Chairs; C" -> A and B are co-chairs, C is not.
    const result = parseConferees(lines('House Conferees Appointed: Aaa, Bbb Co-Chairs; Ccc.'));
    expect(result).toEqual([
      { surname: 'Aaa', chamber: 'House', isChair: true, role: 'Co-Chair' },
      { surname: 'Bbb', chamber: 'House', isChair: true, role: 'Co-Chair' },
      { surname: 'Ccc', chamber: 'House', isChair: false, role: 'Conferee' },
    ]);
  });

  it('labels each group with the role that FOLLOWS it (Chair vs Co-Chair vs plain)', () => {
    expect(
      parseConferees(lines('Senate Conferees Appointed: Inouye Chair; Rhoads Co-Chair; Kanuha.')),
    ).toEqual([
      { surname: 'Inouye', chamber: 'Senate', isChair: true, role: 'Chair' },
      { surname: 'Rhoads', chamber: 'Senate', isChair: true, role: 'Co-Chair' },
      { surname: 'Kanuha', chamber: 'Senate', isChair: false, role: 'Conferee' },
    ]);
  });

  it('recognizes a Vice-Chair marker', () => {
    expect(
      parseConferees(lines('House Conferees Appointed: Aaa, Chair; Bbb, Vice-Chair; Ccc.')),
    ).toEqual([
      { surname: 'Aaa', chamber: 'House', isChair: true, role: 'Chair' },
      { surname: 'Bbb', chamber: 'House', isChair: true, role: 'Vice-Chair' },
      { surname: 'Ccc', chamber: 'House', isChair: false, role: 'Conferee' },
    ]);
  });

  it('handles a single-conferee roster', () => {
    expect(parseConferees(lines('Senate Conferees Appointed: Rhoads, Chair.'))).toEqual([
      { surname: 'Rhoads', chamber: 'Senate', isChair: true, role: 'Chair' },
    ]);
  });

  it('returns [] when no appointment line is present', () => {
    expect(parseConferees(lines('Passed Second Reading and referred to WAM.'))).toEqual([]);
    expect(parseConferees([])).toEqual([]);
    expect(parseConferees(lines('The conference committee will be scheduled.'))).toEqual([]);
  });

  it('is tolerant of extra whitespace and a missing trailing period', () => {
    expect(
      parseConferees(lines('House Conferees Appointed:   Sayama ,  Chair ;  Reyes Oda ')),
    ).toEqual([
      { surname: 'Sayama', chamber: 'House', isChair: true, role: 'Chair' },
      { surname: 'Reyes Oda', chamber: 'House', isChair: false, role: 'Conferee' },
    ]);
  });

  it('parses an "Added" line naming a single legislator with a title prefix', () => {
    // "Representative Garcia added as Conferee." — a different verb ("Added"),
    // a title prefix, and a sentence rather than a roster.
    expect(
      parseConferees(lines('House Conferees Added: Representative Garcia added as Conferee.')),
    ).toEqual([{ surname: 'Garcia', chamber: 'House', isChair: false, role: 'Conferee' }]);
  });

  it('strips the Senator title prefix on an "Added" line', () => {
    expect(
      parseConferees(lines('Senate Conferees Added: Senator Rhoads added as Conferee.')),
    ).toEqual([{ surname: 'Rhoads', chamber: 'Senate', isChair: false, role: 'Conferee' }]);
  });

  it('marks an "Added" conferee as chair when the line says Co-Chair', () => {
    expect(
      parseConferees(lines('House Conferees Added: Representative Garcia added as Co-Chair.')),
    ).toEqual([{ surname: 'Garcia', chamber: 'House', isChair: true, role: 'Co-Chair' }]);
  });

  it('APPENDS an "Added" conferee to an earlier appointed roster for the same chamber', () => {
    const result = parseConferees(
      lines(
        'House Conferees Appointed: Sayama, Chair; Reyes Oda.',
        'House Conferees Added: Representative Garcia added as Conferee.',
      ),
    );
    expect(result).toEqual([
      { surname: 'Sayama', chamber: 'House', isChair: true, role: 'Chair' },
      { surname: 'Reyes Oda', chamber: 'House', isChair: false, role: 'Conferee' },
      { surname: 'Garcia', chamber: 'House', isChair: false, role: 'Conferee' },
    ]);
  });

  it('does not duplicate a conferee already on the roster when re-added', () => {
    const result = parseConferees(
      lines(
        'House Conferees Appointed: Garcia, Chair.',
        'House Conferees Added: Representative Garcia added as Conferee.',
      ),
    );
    expect(result).toEqual([{ surname: 'Garcia', chamber: 'House', isChair: true, role: 'Chair' }]);
  });

  it('handles multiple names on a single "Added" line', () => {
    expect(
      parseConferees(
        lines('House Conferees Added: Representatives Garcia, Lee added as Conferees.'),
      ),
    ).toEqual([
      { surname: 'Garcia', chamber: 'House', isChair: false, role: 'Conferee' },
      { surname: 'Lee', chamber: 'House', isChair: false, role: 'Conferee' },
    ]);
  });

  it('appends an "Added" member even when updates arrive newest-first (production order)', () => {
    // The DB returns status updates date-DESC, so the newer "Added" line comes
    // BEFORE the older "Appointed" line in the array. parseConferees must sort by
    // date so the append lands on the appointed roster, not an empty one.
    const result = parseConferees(
      dated(
        ['4/20/2026', 'House Conferees Added: Representative Garcia added as Conferee.'],
        ['4/15/2026', 'House Conferees Appointed: Sayama, Chair; Reyes Oda.'],
      ),
    );
    expect(result).toEqual([
      { surname: 'Sayama', chamber: 'House', isChair: true, role: 'Chair' },
      { surname: 'Reyes Oda', chamber: 'House', isChair: false, role: 'Conferee' },
      { surname: 'Garcia', chamber: 'House', isChair: false, role: 'Conferee' },
    ]);
  });

  it('lets the latest appointment win when updates arrive newest-first (production order)', () => {
    // Newest-first array: the newer re-appointment (Newmember) is first. Sorting
    // by date ascending makes the LATER appointment win the replace, as intended.
    const result = parseConferees(
      dated(
        ['4/20/2026', 'House Conferees Appointed: Sayama, Chair; Newmember.'],
        ['4/15/2026', 'House Conferees Appointed: Sayama, Chair; Oldmember.'],
      ),
    );
    expect(result).toEqual([
      { surname: 'Sayama', chamber: 'House', isChair: true, role: 'Chair' },
      { surname: 'Newmember', chamber: 'House', isChair: false, role: 'Conferee' },
    ]);
  });
});

describe('sortConfereesByRole / groupConfereesByRole', () => {
  const roster = parseConferees(
    lines(
      'House Conferees Appointed: Sayama Co-Chair; Reyes Oda.',
      'Senate Conferees Appointed: Inouye Chair; Rhoads Co-Chair; Kanuha.',
    ),
  );

  it('orders Chair, then Co-Chairs, then Conferees, keeping House-before-Senate within a role', () => {
    expect(sortConfereesByRole(roster).map((c) => c.surname)).toEqual([
      'Inouye',
      'Sayama',
      'Rhoads',
      'Reyes Oda',
      'Kanuha',
    ]);
  });

  it('groups into role rows with pluralized labels and no empty roles', () => {
    expect(
      groupConfereesByRole(roster).map((g) => [g.label, g.members.map((m) => m.surname)]),
    ).toEqual([
      ['Chair', ['Inouye']],
      ['Co-Chairs', ['Sayama', 'Rhoads']],
      ['Conferees', ['Reyes Oda', 'Kanuha']],
    ]);
  });

  it('returns [] for no conferees', () => {
    expect(groupConfereesByRole([])).toEqual([]);
  });
});
