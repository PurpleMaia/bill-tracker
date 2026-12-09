import { describe, it, expect } from 'vitest';
import { toPublicCapitolUrl } from '@/lib/core/capitol-url';

describe('toPublicCapitolUrl', () => {
  it('rewrites the data. host to www.', () => {
    expect(toPublicCapitolUrl('https://data.capitol.hawaii.gov/sessions/session2025/bills/HB1_.htm')).toBe(
      'https://www.capitol.hawaii.gov/sessions/session2025/bills/HB1_.htm',
    );
  });

  it('keeps the protocol and query string', () => {
    expect(
      toPublicCapitolUrl('http://data.capitol.hawaii.gov/session/measure_indiv.aspx?billtype=SB&billnumber=1&year=2025'),
    ).toBe('http://www.capitol.hawaii.gov/session/measure_indiv.aspx?billtype=SB&billnumber=1&year=2025');
  });

  it('is case-insensitive on the host', () => {
    expect(toPublicCapitolUrl('https://DATA.Capitol.Hawaii.gov/doc.pdf')).toBe('https://www.capitol.hawaii.gov/doc.pdf');
  });

  it('leaves other URLs alone', () => {
    expect(toPublicCapitolUrl('https://www.capitol.hawaii.gov/x')).toBe('https://www.capitol.hawaii.gov/x');
    expect(toPublicCapitolUrl('https://data.capitol.hawaii.gov.evil.com/x')).toBe(
      'https://data.capitol.hawaii.gov.evil.com/x',
    );
    expect(toPublicCapitolUrl('https://example.com/?u=https://data.capitol.hawaii.gov')).toBe(
      'https://example.com/?u=https://data.capitol.hawaii.gov',
    );
  });

  it('passes empty values through', () => {
    expect(toPublicCapitolUrl(null)).toBeNull();
    expect(toPublicCapitolUrl(undefined)).toBeUndefined();
    expect(toPublicCapitolUrl('')).toBe('');
  });
});
