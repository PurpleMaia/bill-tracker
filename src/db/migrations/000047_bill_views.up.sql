-- What each person has seen of a bill, for the "New" mark on board cards.
-- seen_updates is how many status updates the bill had when they last opened it
-- (or when it first showed on their board). More than that now = something new.
-- A count, not a date or an id: status dates have no time, two updates can share
-- a day, and the scraper may replace rows.
CREATE TABLE IF NOT EXISTS bill_views (
  user_id       uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  bill_id       uuid NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  seen_updates  integer NOT NULL CHECK (seen_updates >= 0),
  seen_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, bill_id)
);
