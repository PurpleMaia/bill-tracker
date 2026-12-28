-- NOT VALID: drafts with no position are kept as they are, because filling one in
-- would say something the writer didn't. New ones are refused.
ALTER TABLE testimonies ALTER COLUMN position SET DEFAULT 'support';
ALTER TABLE testimonies DROP CONSTRAINT IF EXISTS testimonies_position_chosen_check;
ALTER TABLE testimonies ADD CONSTRAINT testimonies_position_chosen_check
  CHECK (position IS NOT NULL) NOT VALID;
