-- Archived bills are never refreshed and current_committee is only computed for live
-- session years (LIVE_SESSION_YEARS), so a value left on an archived bill is stale and
-- would still match Find Bills' "waiting on chair" filter. Clear it for every archived
-- bill (2026 via 000040, and any 2025 rows archived by hand).
--
-- The cleared values are kept in archived_current_committee_backup so the down can put
-- them back: rolling back 000040 makes 2026 live again, and the chair filter reads this
-- column directly.
CREATE TABLE IF NOT EXISTS archived_current_committee_backup (
  bill_id uuid PRIMARY KEY REFERENCES bills(id) ON DELETE CASCADE,
  current_committee text[] NOT NULL
);

INSERT INTO archived_current_committee_backup (bill_id, current_committee)
SELECT id, current_committee FROM bills
WHERE archived = true AND current_committee IS NOT NULL
ON CONFLICT (bill_id) DO UPDATE SET current_committee = EXCLUDED.current_committee;

UPDATE bills SET current_committee = NULL WHERE archived = true AND current_committee IS NOT NULL;
