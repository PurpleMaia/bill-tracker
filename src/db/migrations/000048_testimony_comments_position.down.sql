-- NOT VALID: existing 'comments' rows are kept as they are, because turning them
-- into 'support' would change what someone said. New ones are refused.
ALTER TABLE testimonies DROP CONSTRAINT IF EXISTS testimonies_position_check;
ALTER TABLE testimonies ADD CONSTRAINT testimonies_position_check
  CHECK (position IN ('support', 'oppose', 'support_with_amendments')) NOT VALID;
