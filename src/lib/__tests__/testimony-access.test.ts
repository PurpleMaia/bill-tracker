import { describe, it, expect } from 'vitest';
import { audienceLabel, testimonyAccess } from '@/lib/testimony/testimony-access';

describe('testimonyAccess', () => {
  it('lets the author read and edit their own testimony', () => {
    expect(testimonyAccess({ viewerId: 'u1', ownerId: 'u1', rowTenantId: null })).toEqual({ read: true, edit: true });
    expect(
      testimonyAccess({ viewerId: 'u1', ownerId: 'u1', rowTenantId: 't1', viewerTenantId: 't2', viewerOrgRole: 'worker' }),
    ).toEqual({ read: true, edit: true });
  });

  it('lets a worker in the same org read but not edit', () => {
    expect(
      testimonyAccess({ viewerId: 'u2', ownerId: 'u1', rowTenantId: 't1', viewerTenantId: 't1', viewerOrgRole: 'worker' }),
    ).toEqual({ read: true, edit: false });
  });

  it('lets an admin in the same org read and edit', () => {
    expect(
      testimonyAccess({ viewerId: 'u2', ownerId: 'u1', rowTenantId: 't1', viewerTenantId: 't1', viewerOrgRole: 'admin' }),
    ).toEqual({ read: true, edit: true });
  });

  it('keeps testimony written without an org private, even from admins', () => {
    expect(
      testimonyAccess({ viewerId: 'u2', ownerId: 'u1', rowTenantId: null, viewerTenantId: 't1', viewerOrgRole: 'admin' }),
    ).toEqual({ read: false, edit: false });
  });

  it('denies members and admins of a different org', () => {
    expect(
      testimonyAccess({ viewerId: 'u2', ownerId: 'u1', rowTenantId: 't1', viewerTenantId: 't2', viewerOrgRole: 'admin' }),
    ).toEqual({ read: false, edit: false });
  });

  it('denies a signed-in user with no org context', () => {
    expect(testimonyAccess({ viewerId: 'u2', ownerId: 'u1', rowTenantId: 't1' })).toEqual({ read: false, edit: false });
  });
});

describe('audienceLabel', () => {
  it('names the org, or says it is private', () => {
    expect(audienceLabel('Sample Food Coalition')).toBe('Shared with Sample Food Coalition');
    expect(audienceLabel(null)).toBe('Only you can see this');
  });
});
