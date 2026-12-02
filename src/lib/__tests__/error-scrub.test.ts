import { describe, it, expect } from 'vitest';
import {
  environmentFromAppUrl,
  redactEmails,
  scrubEvent,
  stripUrlQuery,
  type ScrubbableEvent,
} from '../core/error-scrub';

describe('redactEmails', () => {
  it('replaces every email address', () => {
    expect(redactEmails('User a.b+c@example.org and d@test.co failed')).toBe(
      'User [email] and [email] failed',
    );
  });

  it('leaves text without an email alone', () => {
    expect(redactEmails('relation "bills" does not exist')).toBe('relation "bills" does not exist');
  });
});

describe('stripUrlQuery', () => {
  it('drops the query string', () => {
    expect(stripUrlQuery('https://x.org/reset-password?token=abc')).toBe('https://x.org/reset-password');
  });

  it('drops a fragment', () => {
    expect(stripUrlQuery('/find-bills#section')).toBe('/find-bills');
  });

  it('returns a clean path unchanged', () => {
    expect(stripUrlQuery('/api/bills/12')).toBe('/api/bills/12');
  });
});

describe('scrubEvent', () => {
  it('removes the user and everything sensitive on the request', () => {
    const event: ScrubbableEvent = {
      user: { id: 'u1', email: 'a@example.org', ip_address: '10.0.0.1' },
      request: {
        method: 'POST',
        url: 'https://x.org/register?invite=SECRET',
        query_string: 'invite=SECRET',
        cookies: { session: 'tok' },
        headers: { cookie: 'session=tok', 'user-agent': 'UA' },
        data: { password: 'hunter2' },
      },
    };

    const out = scrubEvent(event);

    expect(out.user).toBeUndefined();
    expect(out.request).toEqual({ method: 'POST', url: 'https://x.org/register' });
    expect(JSON.stringify(out)).not.toMatch(/SECRET|hunter2|tok|example\.org/);
  });

  it('redacts emails in the message and exception values but keeps the rest', () => {
    const out = scrubEvent({
      message: 'Error inviting a@example.org',
      exception: {
        values: [{ type: 'Error', value: 'duplicate key for b@example.org', stacktrace: { frames: [] } }],
      },
    });

    expect(out.message).toBe('Error inviting [email]');
    expect(out.exception?.values?.[0]).toEqual({
      type: 'Error',
      value: 'duplicate key for [email]',
      stacktrace: { frames: [] },
    });
  });

  it('cleans breadcrumb URLs, messages and console arguments', () => {
    const out = scrubEvent({
      breadcrumbs: [
        { category: 'fetch', data: { url: '/api/auth/reset-password?token=abc', status_code: 500 } },
        { category: 'navigation', data: { from: '/login?next=/tracker', to: '/tracker#top' } },
        { category: 'console', message: 'failed for a@example.org', data: { arguments: [{ secret: 1 }] } },
      ],
    });

    expect(out.breadcrumbs).toEqual([
      { category: 'fetch', data: { url: '/api/auth/reset-password', status_code: 500 } },
      { category: 'navigation', data: { from: '/login', to: '/tracker' } },
      { category: 'console', message: 'failed for [email]', data: {} },
    ]);
  });

  it('drops raw console arguments from extra and keeps other extra data', () => {
    const out = scrubEvent({ extra: { arguments: ['x', { body: 'testimony text' }], route: '/api/bills' } });
    expect(out.extra).toEqual({ route: '/api/bills' });
  });

  it('handles an event with none of the optional parts', () => {
    expect(scrubEvent({})).toEqual({});
  });
});

describe('environmentFromAppUrl', () => {
  it('uses the hostname of the app URL', () => {
    expect(environmentFromAppUrl('https://bill-tracker-next.purplemaia.org')).toBe(
      'bill-tracker-next.purplemaia.org',
    );
    expect(environmentFromAppUrl('http://localhost:9002')).toBe('localhost');
  });

  it('falls back to unknown when the URL is missing or invalid', () => {
    expect(environmentFromAppUrl(undefined)).toBe('unknown');
    expect(environmentFromAppUrl('not a url')).toBe('unknown');
  });
});
