-- Archived bills are never refreshed and current_committee is only computed for live
-- session years (LIVE_SESSION_YEARS), so a value left on an archived bill is stale and
-- would still match Find Bills' "waiting on chair" filter. Clear it for every archived
-- bill (2026 via 000040, and any 2025 rows archived by hand).
UPDATE bills SET current_committee = NULL WHERE archived = true AND current_committee IS NOT NULL;
