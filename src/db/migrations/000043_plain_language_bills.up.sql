-- Plain-language bills (docs/superpowers/specs/2026-12-08-plain-language-bills-design.md)

-- 1. Three-position AI setting. generate = may trigger AI summaries and sees
--    them; view = sees summaries others generated (default); off = no AI text.
--    ai_opt_in is kept (no longer read) so a build still running the old code
--    keeps working during the deploy; drop it in a later migration.
ALTER TABLE user_preferences
  ADD COLUMN IF NOT EXISTS ai_preference text NOT NULL DEFAULT 'view';

ALTER TABLE user_preferences
  DROP CONSTRAINT IF EXISTS user_preferences_ai_preference_check;
ALTER TABLE user_preferences
  ADD CONSTRAINT user_preferences_ai_preference_check
  CHECK (ai_preference IN ('generate', 'view', 'off'));

-- Opted-in users keep generating. A false ai_opt_in almost always means
-- "never touched" (a row is created when ANY preference is saved), and the old
-- switch only governed generating with one's own account, so it maps to view.
UPDATE user_preferences SET ai_preference = 'generate' WHERE ai_opt_in = true;

-- 2. Short plain-language headline, generated in the same call as the version's
--    ai_summary. bill_versions is populated by bill-scraper; this column is
--    app-owned and additive.
ALTER TABLE bill_versions
  ADD COLUMN IF NOT EXISTS ai_headline text;

-- 3. Shared cache for "what changed between these two versions" summaries.
--    Generated once by a generate user, then read by everyone allowed to see AI.
CREATE TABLE IF NOT EXISTS version_diff_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  older_version_id uuid NOT NULL REFERENCES bill_versions(id) ON DELETE CASCADE,
  newer_version_id uuid NOT NULL REFERENCES bill_versions(id) ON DELETE CASCADE,
  ai_summary text NOT NULL,
  summary_prompt_version text NOT NULL,
  summary_generated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (older_version_id, newer_version_id)
);
