-- Testimony positions: add "support with amendments" and retire "comments".
-- 'comments' was the column default, so most rows holding it are drafts whose writer never
-- picked a position; they move to 'support', the new default.
ALTER TABLE testimonies DROP CONSTRAINT IF EXISTS testimonies_position_check;
UPDATE testimonies SET position = 'support' WHERE position = 'comments';
ALTER TABLE testimonies ALTER COLUMN position SET DEFAULT 'support';
ALTER TABLE testimonies ADD CONSTRAINT testimonies_position_check
  CHECK (position IN ('support', 'oppose', 'support_with_amendments'));
