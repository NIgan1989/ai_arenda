-- Q-756 (2026-12-25): the optional «Документ о праве» took an already approved place off the map. Attaching it to a
-- shown place records a separate owner review «Проверка документа о праве: …»; the view took the latest owner review
-- of the place, so a pending or refused document review made the place «not admitted» (no pin for guests, bookings
-- refused by pilot_owner_review_required). The document only gives the mark «Жильё проверено» (decision 2026-11-22),
-- so its review is left out of the admission. substr, not LIKE: D1 caps LIKE patterns at 50 bytes.
DROP VIEW pilot_property_admissions;
--> statement-breakpoint
CREATE VIEW pilot_property_admissions AS
 SELECT p.id,p.owner_id,
 COALESCE((SELECT r.status='approved' AND (r.valid_until IS NULL OR r.valid_until>unixepoch())
  FROM participant_reviews r WHERE r.user_id=p.owner_id AND r.role='owner' AND r.property_id=COALESCE((SELECT u.lead_id FROM room_units u WHERE u.property_id=p.id),p.id)
  AND r.property_revision=COALESCE((SELECT revision FROM review_property_bindings b WHERE b.property_id=COALESCE((SELECT u.lead_id FROM room_units u WHERE u.property_id=p.id),p.id)),0)
  AND substr(COALESCE(r.reference,''),1,26)<>'Проверка документа о праве'
  ORDER BY COALESCE(r.reviewed_at,r.created_at) DESC,r.created_at DESC,r.rowid DESC LIMIT 1),0) owner_reviewed,
 EXISTS(SELECT 1 FROM phone_verifications v WHERE v.user_id=p.owner_id AND v.verified_at IS NOT NULL) owner_phone_verified
 FROM properties p;
