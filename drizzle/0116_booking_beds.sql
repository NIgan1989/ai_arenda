-- «Несколько мест одной бронью» (2026-11-29, lib/room-units.ts BEDS): a booking of a company on a card of many alike
-- stands on one bed or room and holds the others by blocks 'bed:<booking id>' of their own calendar sources.
-- The blocks follow the booking: its new times move them, and once it is neither requested nor confirmed they go.
CREATE TRIGGER booking_beds_follow AFTER UPDATE OF start,end,occupied_until ON bookings WHEN NEW.status IN ('requested','confirmed') BEGIN
 UPDATE external_blocks SET start=NEW.start,end=MAX(NEW.occupied_until,NEW.start+1) WHERE event_uid='bed:'||NEW.id;
END;
CREATE TRIGGER booking_beds_release AFTER UPDATE OF status ON bookings WHEN NEW.status NOT IN ('requested','confirmed') BEGIN
 DELETE FROM external_blocks WHERE event_uid='bed:'||NEW.id;
END;
CREATE TRIGGER booking_beds_delete AFTER DELETE ON bookings BEGIN
 DELETE FROM external_blocks WHERE event_uid='bed:'||OLD.id;
END;
