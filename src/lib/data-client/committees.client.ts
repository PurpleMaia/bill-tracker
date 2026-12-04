import { defineClient } from './define-client';
import { getCommitteeNamesAction, getCommitteeOptionsAction } from '@/app/actions/committees';
import type { CommitteeNameMap, CommitteeOption } from '@/db/queries/committees';

async function getCommitteeNamesFetch(): Promise<CommitteeNameMap> {
  const res = await fetch('/api/committees');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to load committee names');
  }
  return res.json();
}

async function getCommitteeOptionsFetch(): Promise<CommitteeOption[]> {
  const res = await fetch('/api/committees/options');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to load committees');
  }
  return res.json();
}

export const committeesClient = defineClient('committees', {
  getNames: { action: getCommitteeNamesAction, fetch: getCommitteeNamesFetch },
  getOptions: { action: getCommitteeOptionsAction, fetch: getCommitteeOptionsFetch },
});
