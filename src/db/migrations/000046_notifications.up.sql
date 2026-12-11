-- In-app notifications, shown in the avatar menu. One row per recipient.
-- Today the only type is 'bill_comment': a teammate commented on a bill the
-- recipient tracks in that org. Rows go away with the comment, bill, org or user.
CREATE TABLE IF NOT EXISTS notifications (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  type           text NOT NULL CHECK (type IN ('bill_comment')),
  tenant_id      uuid REFERENCES tenants(id) ON DELETE CASCADE,
  bill_id        uuid NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  comment_id     uuid REFERENCES bill_comments(id) ON DELETE CASCADE,
  actor_user_id  uuid REFERENCES "user"(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  read_at        timestamptz
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications (user_id) WHERE read_at IS NULL;

-- Email copies of comment notifications; on unless the user turns them off.
ALTER TABLE user_preferences
  ADD COLUMN IF NOT EXISTS email_comment_notifications boolean NOT NULL DEFAULT true;
