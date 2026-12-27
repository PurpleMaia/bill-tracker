-- Lets testimony take no side again: 'comments', alongside support, support with
-- changes and oppose. (000044 had retired it.) Existing rows are untouched.
ALTER TABLE testimonies DROP CONSTRAINT IF EXISTS testimonies_position_check;
ALTER TABLE testimonies ADD CONSTRAINT testimonies_position_check
  CHECK (position IN ('support', 'oppose', 'support_with_amendments', 'comments'));
