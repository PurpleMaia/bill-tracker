'use server';

import { optionalSession } from '@/lib/auth/auth-guards';
import {
  getCommitteeNames,
  getCommitteeOptions,
  type CommitteeNameMap,
  type CommitteeOption,
} from '@/db/queries/committees';

/** Server-action arm for data.committees.getNames. Committee names are public. */
export async function getCommitteeNamesAction(): Promise<CommitteeNameMap> {
  await optionalSession.fromAction();
  return getCommitteeNames();
}

/** Server-action arm for data.committees.getOptions. Public, like the names. */
export async function getCommitteeOptionsAction(): Promise<CommitteeOption[]> {
  await optionalSession.fromAction();
  return getCommitteeOptions();
}
