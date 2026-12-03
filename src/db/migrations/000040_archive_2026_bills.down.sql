-- Un-archive 2026. Assumes no 2026 bill was archived before 000040 (none were).
UPDATE bills SET archived = false WHERE year = 2026 AND archived = true;
