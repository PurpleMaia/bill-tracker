-- A draft whose writer has not said where they stand yet has no position (NULL).
-- Until now every new draft was stored as 'support' before anyone chose it.
-- Existing rows are untouched.
ALTER TABLE testimonies DROP CONSTRAINT IF EXISTS testimonies_position_chosen_check;
ALTER TABLE testimonies ALTER COLUMN position DROP DEFAULT;
ALTER TABLE testimonies ALTER COLUMN position DROP NOT NULL;
