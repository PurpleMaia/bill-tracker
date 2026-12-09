DROP TABLE IF EXISTS version_diff_summaries;

ALTER TABLE bill_versions
  DROP COLUMN IF EXISTS ai_headline;

-- Carry any change made through the new setting back to the old switch.
UPDATE user_preferences SET ai_opt_in = (ai_preference = 'generate');

ALTER TABLE user_preferences
  DROP CONSTRAINT IF EXISTS user_preferences_ai_preference_check;
ALTER TABLE user_preferences
  DROP COLUMN IF EXISTS ai_preference;
