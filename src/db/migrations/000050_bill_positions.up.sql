-- Where each person stands on a bill: one private answer per person per bill.
-- Set in the bill details, on the contact page or in the testimony writer, and
-- read by all three. No row means they haven't said.
CREATE TABLE IF NOT EXISTS bill_positions (
  user_id     uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  bill_id     uuid NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  position    text NOT NULL CHECK (position IN ('support', 'support_with_amendments', 'oppose', 'comments')),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, bill_id)
);

-- Start from testimony people have already sent, the latest for each bill. Drafts
-- are left out: before 000049 every draft was stored as 'support' unasked.
INSERT INTO bill_positions (user_id, bill_id, position, updated_at)
SELECT DISTINCT ON (user_id, bill_id) user_id, bill_id, position, submitted_at
FROM testimonies
WHERE submitted_at IS NOT NULL AND position IS NOT NULL
ORDER BY user_id, bill_id, submitted_at DESC
ON CONFLICT (user_id, bill_id) DO NOTHING;
