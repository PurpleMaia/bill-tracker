-- Which committee a "request a hearing" contact was for, like testimonies'
-- hearing rounds (000036). A bill that moves to its next committee asks for a
-- new contact; one still in the same committee doesn't. Both NULL for rows from
-- before this migration and for non-hearing stages (conference, Governor, ...).
ALTER TABLE legislator_contacts
  ADD COLUMN IF NOT EXISTS chamber text CHECK (chamber IN ('house', 'senate')),
  ADD COLUMN IF NOT EXISTS committee text;
