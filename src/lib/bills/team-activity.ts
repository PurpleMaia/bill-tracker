import type { TeamTestimonyStatus } from '@/types/testimony';

/** "Kai", "Kai and Lena", "Kai, Lena and Noe", "Kai, Lena and 2 others". */
export function formatNames(names: readonly string[], max = 3): string {
  const unique = Array.from(new Set(names.filter(Boolean)));
  if (unique.length === 0) return '';
  if (unique.length === 1) return unique[0];
  if (unique.length <= max) return `${unique.slice(0, -1).join(', ')} and ${unique[unique.length - 1]}`;
  const rest = unique.length - (max - 1);
  return `${unique.slice(0, max - 1).join(', ')} and ${rest} others`;
}

export interface TeamTestimonyChip {
  kind: 'submitted' | 'drafting';
  label: string;
  tooltip: string;
}

/**
 * The bill card's chip for teammates' testimony: who testified, once anyone
 * else in the org submitted for the current hearing, else "Team drafting" while
 * someone is writing.
 * Null when no teammate has written testimony for the bill.
 */
export function teamTestimonyChip(team: TeamTestimonyStatus | undefined): TeamTestimonyChip | null {
  if (!team) return null;
  const { submittedBy, draftingBy } = team;
  if (submittedBy.length > 0) {
    const drafting = draftingBy.length > 0 ? ` ${formatNames(draftingBy)} ${draftingBy.length === 1 ? 'is' : 'are'} still drafting.` : '';
    return {
      kind: 'submitted',
      label: `${formatNames(submittedBy, 2)} testified for your team`,
      tooltip: `Submitted by ${formatNames(submittedBy)}.${drafting}`,
    };
  }
  if (draftingBy.length > 0) {
    return {
      kind: 'drafting',
      label: 'Team drafting',
      tooltip: `${formatNames(draftingBy)} ${draftingBy.length === 1 ? 'is' : 'are'} writing testimony for this bill.`,
    };
  }
  return null;
}

/** Who on the team tracks a bill the viewer doesn't ("Kai and Lena"), or null when the viewer does. */
export function trackedByTeammates(
  trackers: readonly { id: string; name?: string; username: string | null }[] | undefined,
  viewerId: string | null | undefined,
): string | null {
  if (!trackers?.length || trackers.some((t) => t.id === viewerId)) return null;
  return formatNames(trackers.map((t) => t.name ?? t.username ?? ''), 2) || null;
}

/** Who logged the contacts behind a "Contacted" chip, the user first as "you". */
export function contactedByNames(contacts: readonly { mine: boolean; contactedBy: string | null }[]): string {
  const names = contacts.filter((c) => !c.mine && c.contactedBy).map((c) => c.contactedBy as string);
  const withYou = contacts.some((c) => c.mine) ? ['you', ...names] : names;
  return formatNames(withYou);
}
