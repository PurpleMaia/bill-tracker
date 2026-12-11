import type { ContactMethod, ContactRound, ContactStage } from '@/lib/legislators/contact-stage';

export type { ContactMethod, ContactRound, ContactStage };

/** One logged outreach to a legislator (or the Governor's office) about a bill. */
export interface LegislatorContact {
  id: string;
  billId: string;
  stage: ContactStage;
  /** Who was contacted, as shown on the contact page ("Rep. Jane Doe", "Governor's office"). */
  recipient: string;
  method: ContactMethod;
  note: string | null;
  /** The committee a `hearing` contact asked; both null for other stages and older rows. */
  chamber: ContactRound['chamber'] | null;
  committee: string | null;
  /** ISO timestamp. */
  contactedAt: string;
  /** Display name of the user who logged it. */
  contactedBy: string;
  /** Logged by the current user (only these can be removed). */
  mine: boolean;
}

export interface LogContactsInput {
  billId: string;
  stage: ContactStage;
  /** One row is logged per recipient. */
  recipients: string[];
  method: ContactMethod;
  note?: string | null;
  /**
   * The committee asked to hear the bill (`hearing` stage only; ignored for
   * other stages). The caller passes the round it showed, so the record matches
   * what the opportunity list compares against.
   */
  round?: ContactRound | null;
  /** The org the user acted for; teammates in it see the contact. */
  tenantId?: string;
}
