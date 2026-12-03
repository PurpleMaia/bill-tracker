-- Restore the committees 000041 cleared, then drop the backup.
UPDATE bills b SET current_committee = bk.current_committee
FROM archived_current_committee_backup bk
WHERE bk.bill_id = b.id;

DROP TABLE IF EXISTS archived_current_committee_backup;
