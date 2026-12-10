-- Restores the original positions. Lossy: 'support_with_amendments' becomes 'support', and rows
-- the up migration moved from 'comments' to 'support' stay 'support'.
ALTER TABLE testimonies DROP CONSTRAINT IF EXISTS testimonies_position_check;
UPDATE testimonies SET position = 'support' WHERE position = 'support_with_amendments';
ALTER TABLE testimonies ALTER COLUMN position SET DEFAULT 'comments';
ALTER TABLE testimonies ADD CONSTRAINT testimonies_position_check
  CHECK (position IN ('support', 'oppose', 'comments'));
