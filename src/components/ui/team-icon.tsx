import { createLucideIcon } from 'lucide-react';

/** Three people: your team. Lucide's own groups stop at two, so this is drawn to match them. */
export const TeamIcon = createLucideIcon('Team', [
  ['circle', { cx: '12', cy: '7', r: '3.5', key: 'middle-head' }],
  ['path', { d: 'M6 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1', key: 'middle-body' }],
  ['path', { d: 'M5.5 6.2a2.8 2.8 0 0 0 0 5.4', key: 'left-head' }],
  ['path', { d: 'M2 19v-1a4 4 0 0 1 2-3.4', key: 'left-body' }],
  ['path', { d: 'M18.5 6.2a2.8 2.8 0 0 1 0 5.4', key: 'right-head' }],
  ['path', { d: 'M22 19v-1a4 4 0 0 0-2-3.4', key: 'right-body' }],
]);
