export type BoardMode = 'own' | 'active-boards';

export interface CardVisibility {
  showTestimonyAlert: boolean;
  showTrackedCount: boolean;
  showLlmActions: boolean;
  showRemoveAssign: boolean;
  showTrackForSelf: boolean;
}

/**
 * What controls a bill card renders, by board surface. Active Boards is a
 * read-only view of another org's board: owner-only controls are hidden and
 * Track is offered instead (signed out, it goes to log in first).
 */
export function cardVisibility(mode: BoardMode): CardVisibility {
  const activeBoards = mode === 'active-boards';
  return {
    showTestimonyAlert: !activeBoards,
    showTrackedCount: !activeBoards,
    showLlmActions: !activeBoards,
    showRemoveAssign: !activeBoards,
    showTrackForSelf: activeBoards,
  };
}
