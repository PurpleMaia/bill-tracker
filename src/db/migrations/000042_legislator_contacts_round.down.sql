ALTER TABLE legislator_contacts
  DROP COLUMN IF EXISTS committee,
  DROP COLUMN IF EXISTS chamber;
