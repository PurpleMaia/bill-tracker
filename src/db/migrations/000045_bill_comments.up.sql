-- Comments on a bill, from the bill dialog's Comments tab.
-- tenant_id set: an org comment, visible to every member of that org.
-- tenant_id NULL: a personal note, visible only to its author.
-- Unlike legislator_contacts, a deleted org takes its comments with it (CASCADE):
-- SET NULL would silently turn org comments into the author's personal notes.
CREATE TABLE IF NOT EXISTS bill_comments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id     uuid NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  tenant_id   uuid REFERENCES tenants(id) ON DELETE CASCADE,
  body        text NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bill_comments_tenant_bill ON bill_comments (tenant_id, bill_id, created_at);
CREATE INDEX IF NOT EXISTS idx_bill_comments_user_bill ON bill_comments (user_id, bill_id) WHERE tenant_id IS NULL;
