import { describe, it, expect } from 'vitest';
import { deadlinesForYear, SESSION_DEADLINES } from '@/lib/testimony/session-deadlines';
import { explainDeadBill } from '@/lib/bills/dead-bill-explanation';

describe('deadlinesForYear', () => {
  it('returns each session year its own calendar', () => {
    expect(deadlinesForYear(2025).session).toBe(2025);
    expect(deadlinesForYear(2025).deadlines.first_decking).toBe('2025-02-28');
    expect(deadlinesForYear(2026).deadlines.first_decking).toBe('2026-03-06');
  });

  it('falls back to the current session for a missing or unknown year', () => {
    expect(deadlinesForYear(null)).toBe(SESSION_DEADLINES);
    expect(deadlinesForYear(undefined)).toBe(SESSION_DEADLINES);
    expect(deadlinesForYear(1999)).toBe(SESSION_DEADLINES);
  });

  it('explains a 2025 failure with the 2025 deadline date', () => {
    // An SB held in its first committee never made First Decking.
    const result = explainDeadBill(
      { billNumber: 'SB123', billStatus: 'introduced', committeeAssignment: 'AEN, WAM' },
      [{ statustext: 'Referred to AEN, WAM.', date: '2025-01-22', chamber: 'S' }],
      deadlinesForYear(2025),
      '2026-12-08',
    );
    expect(result.missedDeadline?.date).toMatch(/2025$/);
  });
});
