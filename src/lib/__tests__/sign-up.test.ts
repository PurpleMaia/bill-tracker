import { afterEach, describe, expect, it } from 'vitest';
import { isSignUpOpen } from '@/lib/auth/sign-up';

const original = process.env.OPEN_SIGN_UP;

afterEach(() => {
  if (original === undefined) delete process.env.OPEN_SIGN_UP;
  else process.env.OPEN_SIGN_UP = original;
});

describe('isSignUpOpen', () => {
  it('is closed unless switched on', () => {
    delete process.env.OPEN_SIGN_UP;
    expect(isSignUpOpen()).toBe(false);
  });

  it('opens only for exactly "true"', () => {
    process.env.OPEN_SIGN_UP = 'true';
    expect(isSignUpOpen()).toBe(true);
    for (const value of ['', 'false', '0', '1', 'TRUE']) {
      process.env.OPEN_SIGN_UP = value;
      expect(isSignUpOpen()).toBe(false);
    }
  });
});
