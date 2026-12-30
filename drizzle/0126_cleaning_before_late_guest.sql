-- Q-397 (2026-12-30): a late checkout left the next guest at the door. The next stay had begun and nobody had moved in
-- yet, so its window held the time: a cleaning ordered by the owner or the autopilot was refused with booking_overlap,
-- the home stayed «Ожидает уборки» and the guest never got in. A stay whose start has passed without a check-in no longer
-- holds the time against a cleaning; the cleaning is for that guest. Triggers only, no data changes.
DROP TRIGGER IF EXISTS cleaning_property_interval_insert;
--> statement-breakpoint
CREATE TRIGGER cleaning_property_interval_insert BEFORE INSERT ON cleaning_jobs WHEN NEW.status IN ('open','assigned','in_progress','submitted') BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM bookings b WHERE b.property_id=NEW.property_id AND (NEW.booking_id IS NULL OR b.id<>NEW.booking_id) AND (b.status='confirmed' OR (b.status='requested' AND b.expires_at>unixepoch())) AND b.start<NEW.end AND b.occupied_until>NEW.start
  AND NOT (b.status='confirmed' AND b.start<=unixepoch() AND NOT EXISTS(SELECT 1 FROM booking_terms t WHERE t.booking_id=b.id AND t.actual_checkin IS NOT NULL))) THEN RAISE(ABORT,'booking_overlap') END;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS booking_update_cleaning_guard;
--> statement-breakpoint
CREATE TRIGGER booking_update_cleaning_guard BEFORE UPDATE OF start,end,occupied_until,status ON bookings
WHEN NEW.status='confirmed' OR (NEW.status='requested' AND NEW.expires_at>unixepoch()) BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM cleaning_jobs j WHERE j.property_id=NEW.property_id AND j.status IN ('open','assigned','in_progress','submitted') AND (j.booking_id IS NULL OR j.booking_id<>NEW.id) AND j.start<NEW.occupied_until AND j.end>NEW.start)
  AND NOT (NEW.status='confirmed' AND NEW.start<=unixepoch() AND NOT EXISTS(SELECT 1 FROM booking_terms t WHERE t.booking_id=NEW.id AND t.actual_checkin IS NOT NULL)) THEN RAISE(ABORT,'booking_overlap') END;
END;
