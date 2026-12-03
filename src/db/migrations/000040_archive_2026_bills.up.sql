-- Archive the 2026 session. data.capitol.hawaii.gov no longer serves pages for archived
-- sessions, so 2026 bills can't be scraped; archived bills drop out of default views and
-- the "Refresh" button is disabled for them. 2025 was archived by hand the same way.
-- Data-only: bills.archived is shared with bill-scraper, which skips archived bills.
UPDATE bills SET archived = true WHERE year = 2026 AND archived = false;
