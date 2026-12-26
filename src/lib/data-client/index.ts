// ==============================================
// DATA CLIENT
// ==============================================
// Single entry point for client components and hooks to reach the server.
// Import `data` and call e.g. `data.bills.getBills({ ... })` — the transport
// (Server Action vs API-route fetch) is chosen per-operation by transport.ts
// and is invisible to callers. See define-client.ts for the contract.

import { authClient } from './auth.client';
import { billViewsClient } from './bill-views.client';
import { billsClient } from './bills.client';
import { proposalsClient } from './proposals.client';
import { accessClient } from './access.client';
import { preferencesClient } from './preferences.client';
import { profileClient } from './profile.client';
import { testimonyClient } from './testimony.client';
import { boardsClient } from './boards.client';
import { summariesClient } from './summaries.client';
import { legislatorsClient } from './legislators.client';
import { committeesClient } from './committees.client';
import { calendarClient } from './calendar.client';
import { contactsClient } from './contacts.client';
import { commentsClient } from './comments.client';
import { notificationsClient } from './notifications.client';
import { recommendationsClient } from './recommendations.client';
import { analyticsClient } from './analytics.client';

export const data = {
  auth: authClient,
  bills: billsClient,
  billViews: billViewsClient,
  proposals: proposalsClient,
  access: accessClient,
  preferences: preferencesClient,
  profile: profileClient,
  testimony: testimonyClient,
  boards: boardsClient,
  summaries: summariesClient,
  legislators: legislatorsClient,
  committees: committeesClient,
  calendar: calendarClient,
  contacts: contactsClient,
  comments: commentsClient,
  notifications: notificationsClient,
  recommendations: recommendationsClient,
  analytics: analyticsClient,
};

export type { Transport } from './transport';
