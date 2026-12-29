// PURE: what a contact asks for, by where the bill is and where the person
// stands on it. The contact page, the bill details and Take Action all word the
// ask from here, so none of them assumes a side nobody took.
import {
  LEGISLATOR_GREETING,
  NAME_PLACEHOLDER,
  NEUTRAL_GREETING,
  buildBaseScript,
  buildCallScript,
  buildConferenceBaseScript,
  buildConferenceCallScript,
  buildOverrideBaseScript,
  buildOverrideCallScript,
  committeePhrase,
  measurePhrase,
} from '@/lib/legislators/contact-script';
import type { ContactStage } from '@/lib/legislators/contact-stage';
import { GOVERNOR_GREETING, buildGovernorBaseScript, buildGovernorCallScript } from '@/lib/legislators/governor-contact';
import { POSITION_CHOICES, type PositionChoice } from '@/lib/testimony/positions';
import type { TestimonyPosition } from '@/types/testimony';

/** A side a letter can be written for. */
export type ContactSide = 'support' | 'support_with_amendments' | 'oppose';

/** From here on the bill's words are final: it can only become law or not. */
const isFinal = (stage: ContactStage) => stage === 'governor' || stage === 'intentToVeto' || stage === 'override';

/** The side someone's position puts them on at this stage; null when it doesn't say. */
export function contactSide(position: TestimonyPosition | null | undefined, stage: ContactStage): ContactSide | null {
  if (!position || position === 'comments') return null;
  return isFinal(stage) && position === 'support_with_amendments' ? 'support' : position;
}

export function contactSideChoices(stage: ContactStage): PositionChoice[] {
  return POSITION_CHOICES.filter(({ value }) => value !== 'comments' && !(isFinal(stage) && value === 'support_with_amendments'));
}

/**
 * The ask as an action ("Ask the Governor to veto it"). `committee` is who to
 * ask for a hearing; `bill` stands in for "it" where nothing else names the bill.
 */
export function contactAsk(
  stage: ContactStage,
  side: ContactSide | null,
  { committee = 'the committee chairs', bill = 'it' }: { committee?: string; bill?: string } = {},
): string {
  const oppose = side === 'oppose';
  const withChanges = side === 'support_with_amendments' ? ', with your changes' : '';
  switch (stage) {
    case 'hearing':
      if (!side) return `Tell ${committee} where you stand`;
      return oppose ? `Ask ${committee} not to hear ${bill}` : `Ask ${committee} to hear ${bill}${withChanges}`;
    case 'conference':
      if (!side) return 'Tell the conferees where you stand';
      return oppose ? `Ask the conferees not to pass ${bill}` : `Ask the conferees to agree on ${bill}${withChanges}`;
    case 'governor':
      if (!side) return 'Tell the Governor where you stand';
      return `Ask the Governor to ${oppose ? 'veto' : 'sign'} ${bill}`;
    case 'intentToVeto':
      if (!side) return 'Tell the Governor where you stand';
      return oppose ? `Ask the Governor to veto ${bill}` : `Ask the Governor not to veto ${bill}`;
    case 'override':
      if (!side) return 'Tell your legislators where you stand';
      return oppose ? `Ask legislators to let the veto of ${bill} stand` : `Ask legislators to override the veto of ${bill}`;
  }
}

export interface ContactMessageInput {
  stage: ContactStage;
  side: ContactSide;
  billNumber: string;
  billTitle: string | null;
  userName?: string;
  /** The committee holding the bill (`hearing` only). */
  committeeName?: string;
  /** Its hearing is already set, so there is no hearing to ask for (`hearing` only). */
  hearingSet?: boolean;
}

export interface ContactMessage {
  subject: string;
  body: string;
  /** What to say on the phone. */
  call: string;
}

/** The first draft of the message and the phone script, for the person's own side. */
export function buildContactMessage(input: ContactMessageInput): ContactMessage {
  const { stage, side, billNumber, billTitle, userName, committeeName, hearingSet } = input;
  const measure = measurePhrase(billNumber, billTitle);
  const spoken = measurePhrase(billNumber, billTitle, { trailingComma: false });
  const committee = committeePhrase(committeeName);
  const oppose = side === 'oppose';

  const letter = (greeting: string, subject: string, paragraphs: string[], call: string[]): ContactMessage => ({
    subject,
    body: [
      greeting,
      ...paragraphs,
      'Thank you for your time and consideration.',
      `Mahalo nui loa,\n${userName ?? NAME_PLACEHOLDER}`,
    ].join('\n\n'),
    call: [`Hi, my name is ${userName ?? NAME_PLACEHOLDER} and I'm a Hawaii resident.`, ...call].join('\n\n'),
  });
  const ready = (written: { subject: string; body: string }, call: string): ContactMessage => ({ ...written, call });

  if (stage === 'hearing' && hearingSet) {
    const stand = oppose ? 'oppose' : 'support';
    const but = side === 'support_with_amendments' ? ' with changes' : '';
    return letter(
      NEUTRAL_GREETING,
      `Please ${stand} ${billNumber}${but}`,
      [
        `I am writing as a Hawaii resident to respectfully ask you to ${stand} ${measure}${but ? ' with changes' : ''} when it is heard before ${committee}.`,
        oppose
          ? 'I have concerns about what this measure would do, and I hope the committee will not pass it.'
          : but
            ? 'I support what this measure sets out to do, and I believe some changes would make it work better for our community.'
            : 'I believe this measure will make a real difference for our community, and I hope the committee will pass it.',
      ],
      [
        `I'm calling to respectfully ask ${committee} to ${stand} ${spoken}${but} at its hearing.`,
        `${oppose ? 'I have concerns about what it would do.' : but ? 'I support it, and I think some changes would make it better.' : 'It matters to me and my community.'} Thank you for your time.`,
      ],
    );
  }

  switch (stage) {
    case 'hearing':
      if (oppose) {
        return letter(
          NEUTRAL_GREETING,
          `Please do not hear ${billNumber}`,
          [
            `I am writing to respectfully ask that ${measure} not be scheduled for a hearing before ${committee}.`,
            'I have concerns about what this measure would do, and I do not believe it should move forward.',
          ],
          [
            `I'm calling to respectfully ask ${committee} not to schedule a hearing for ${spoken}.`,
            'I have concerns about what it would do. Thank you for your time.',
          ],
        );
      }
      if (side === 'support_with_amendments') {
        return letter(
          NEUTRAL_GREETING,
          `Hearing request for ${billNumber}, with changes`,
          [
            `I am writing to respectfully request a hearing for ${measure} before ${committee}.`,
            'I support what this measure sets out to do, and I believe some changes would make it work better for our community. A hearing would give the public a chance to weigh in on them.',
          ],
          [
            `I'm calling to respectfully ask ${committee} to schedule a hearing for ${spoken}.`,
            'I support it, and I think some changes would make it better. Thank you for your time.',
          ],
        );
      }
      return ready(buildBaseScript(input), buildCallScript(input));

    case 'conference':
      if (oppose) {
        return letter(
          LEGISLATOR_GREETING,
          `Please do not pass ${billNumber} out of conference`,
          [
            `I am writing as a Hawaii resident to respectfully ask the conference committee not to pass ${measure} out of conference.`,
            'I have concerns about what this measure would do, and I do not believe either version should become law.',
          ],
          [
            `I'm calling to respectfully ask the conferee not to pass ${spoken} out of conference.`,
            'I have concerns about what it would do. Thank you for your time.',
          ],
        );
      }
      if (side === 'support_with_amendments') {
        return letter(
          LEGISLATOR_GREETING,
          `Please improve ${billNumber} in conference`,
          [
            `I am writing as a Hawaii resident to respectfully urge the conference committee to reach agreement on ${measure} and to improve it before it does.`,
            'I support what this measure sets out to do, and I believe some changes would make the final version work better for our community.',
          ],
          [
            `I'm calling to respectfully ask the conferee to help reach agreement on ${spoken}, with some changes.`,
            'I support it, and I think the final version could be better. Thank you for your time.',
          ],
        );
      }
      return ready(buildConferenceBaseScript(input), buildConferenceCallScript(input));

    case 'governor':
    case 'intentToVeto': {
      const intentToVeto = stage === 'intentToVeto';
      if (oppose) {
        return letter(
          GOVERNOR_GREETING,
          `Please veto ${billNumber}`,
          [
            `I am writing as a Hawaii resident to respectfully urge you to ${intentToVeto ? 'follow through on your intent to veto' : 'veto'} ${measure.replace(/,$/, '')}.`,
            'This measure passed both chambers of the Legislature, but I believe it would do more harm than good for our community.',
          ],
          [
            `I'm calling to respectfully ask the Governor to veto ${spoken}.`,
            'I believe it would do more harm than good. Thank you for your time.',
          ],
        );
      }
      return ready(buildGovernorBaseScript({ ...input, intentToVeto }), buildGovernorCallScript({ ...input, intentToVeto }));
    }

    case 'override':
      if (oppose) {
        return letter(
          LEGISLATOR_GREETING,
          `Please let the veto of ${billNumber} stand`,
          [
            `I am writing as a Hawaii resident to respectfully ask you to vote against overriding the Governor's veto of ${measure.replace(/,$/, '')}.`,
            'I believe this measure would do more harm than good for our community, and that the veto should stand.',
          ],
          [
            `I'm calling to respectfully ask the legislator to vote against overriding the Governor's veto of ${spoken}.`,
            'I believe the veto should stand. Thank you for your time.',
          ],
        );
      }
      return ready(buildOverrideBaseScript(input), buildOverrideCallScript(input));
  }
}
