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

  it('cleans breadcrumb URLs and messages, and drops console breadcrumbs', () => {
    const out = scrubEvent({
      breadcrumbs: [
        { category: 'fetch', data: { url: '/api/auth/reset-password?token=abc', status_code: 500 } },
        { category: 'navigation', data: { from: '/login?next=/tracker', to: '/tracker#top' } },
        { category: 'ui.click', message: 'button for a@example.org' },
        { category: 'console', message: 'Password mismatch for user: jdoe', data: { arguments: ['jdoe'] } },
      ],
    });

    expect(out.breadcrumbs).toEqual([
      { category: 'fetch', data: { url: '/api/auth/reset-password', status_code: 500 } },
      { category: 'navigation', data: { from: '/login', to: '/tracker' } },
      { category: 'ui.click', message: 'button for [email]' },
    ]);
  });

  it('keeps only the label of a captured console call', () => {
    const out = scrubEvent({
      logger: 'console',
      message: '[createSession] Failed to create session in database for user ID: u_123 jdoe',
      extra: { arguments: ['[createSession] Failed to create session in database for user ID:', 'u_123', 'jdoe'] },
    });

    expect(out.message).toBe('[createSession] Failed to create session in database for user ID:');
    expect(JSON.stringify(out)).not.toMatch(/u_123|jdoe/);
  });

  it('also cleans the copy of a console message the SDK attaches as an exception', () => {
    const out = scrubEvent({
      logger: 'console',
      message: 'No auth key for user ID: u_123',
      extra: { arguments: ['No auth key for user ID:', 'u_123'] },
      exception: { values: [{ type: 'Error', value: 'No auth key for user ID: u_123' }] },
    });
    expect(out.exception?.values?.[0].value).toBe('No auth key for user ID:');
  });

  it('keeps the message of an Error logged through console.error, minus emails and other arguments', () => {
    // The SDK reports the Error itself here: no joined message, the error text is the exception value.
    const event: ScrubbableEvent = {
      logger: 'console',
      extra: { arguments: ['Registration error:', { name: 'Error' }, 'jdoe'] },
      exception: {
        values: [{ type: 'Error', value: 'connect ECONNREFUSED for a@example.org', stacktrace: { frames: [] } }],
      },
    };
    const out = scrubEvent(event);

    expect(out.message).toBe('Registration error:');
    expect(out.exception?.values?.[0].value).toBe('connect ECONNREFUSED for [email]');
    expect(JSON.stringify(out)).not.toMatch(/jdoe|example\.org/);
  });

  it('redacts an email written into a console label', () => {
    const out = scrubEvent({
      logger: 'console',
      message: 'Failed to update user status for: a@example.org',
      extra: { arguments: ['Failed to update user status for: a@example.org'] },
    });
    expect(out.message).toBe('Failed to update user status for: [email]');
  });

  it('replaces a console message whose first argument is not text', () => {
    const out = scrubEvent({
      logger: 'console',
      message: '{ user: "jdoe" }',
      extra: { arguments: [{ user: 'jdoe' }] },
    });
    expect(out.message).toBe('console.error (details removed)');
  });

  it('leaves a non-console message intact apart from emails', () => {
    const out = scrubEvent({ message: 'Order 42 failed', extra: { arguments: ['x'] } });
    expect(out.message).toBe('Order 42 failed');
  });

  it('drops raw console arguments from extra and keeps other extra data', () => {
    const out = scrubEvent({ extra: { arguments: ['x', { body: 'testimony text' }], route: '/api/bills' } });
    expect(out.extra).toEqual({ route: '/api/bills' });
  });

  it('strips the query string from URL and path fields in contexts', () => {
    const out = scrubEvent({
      contexts: {
        nextjs: {
          request_path: '/reset-password?token=SECRET',
          router_kind: 'App Router',
          router_path: '/reset-password',
        },
        other: { url: 'https://x.org/register?invite=SECRET#top', count: 3 },
        empty: undefined,
      },
    });

    expect(out.contexts).toEqual({
      nextjs: { request_path: '/reset-password', router_kind: 'App Router', router_path: '/reset-password' },
      other: { url: 'https://x.org/register', count: 3 },
      empty: undefined,
    });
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
