-- Companion bills: the Capitol lists each measure's companion(s) (e.g. HB123 <-> SB456).
-- Written by bill-scraper from the bill list's "Companion" column and the measure page's
-- companionLabel. Shape: jsonb array of {"bill_number": "SB456", "year": 2025}, where the
-- year comes from the companion link itself. NULL = not scraped yet; [] = no companion.
-- Read by src/db/queries/companions.ts to show a live companion on dead bills' cards.
ALTER TABLE bills ADD COLUMN IF NOT EXISTS companions jsonb;
