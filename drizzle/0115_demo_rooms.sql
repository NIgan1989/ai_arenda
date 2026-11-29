-- «Места и номера» of the test hostels, hotels and apart-hotels (2026-11-29). Each was one object: a hostel for 16
-- guests sold whole for 4 000 ₸ a day, a hotel with one room. Now, as the owner's form makes them (lib/listing-forms.ts):
-- a hostel is «место в общем номере» for one guest, 4 000 ₸ a bed, 16 beds; a hotel 8 rooms, an apart-hotel 6.
-- The copies are made as lib/room-units.ts setRoomCount makes them: hidden, tied to the card, then shown like the card.
-- Only the test objects (id a10e0000-0000-4000-8001-…) without rooms yet; the copies get ids a10e0000-0000-4000-8009-….
UPDATE properties SET capacity=1 WHERE id LIKE 'a10e0000-0000-4000-8001-%' AND archived_at IS NULL
 AND (SELECT json_extract(d.details,'$.type') FROM property_details d WHERE d.property_id=properties.id)='hostel'
 AND NOT EXISTS(SELECT 1 FROM room_units r WHERE r.lead_id=properties.id OR r.property_id=properties.id);
UPDATE property_details SET details=json_set(details,'$.beds',1) WHERE property_id LIKE 'a10e0000-0000-4000-8001-%' AND json_extract(details,'$.type')='hostel'
 AND NOT EXISTS(SELECT 1 FROM room_units r WHERE r.lead_id=property_details.property_id OR r.property_id=property_details.property_id);
-- The rooms to make, kept while the copies are written: the leads stop matching once room_units has them.
CREATE TABLE demo_rooms_0115 AS WITH RECURSIVE k(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM k WHERE i<15), leads AS (SELECT p.id,CASE json_extract(d.details,'$.type') WHEN 'hostel' THEN 16 WHEN 'hotel' THEN 8 ELSE 6 END n FROM properties p JOIN property_details d ON d.property_id=p.id
  WHERE p.id LIKE 'a10e0000-0000-4000-8001-%' AND p.archived_at IS NULL AND json_extract(d.details,'$.type') IN ('hostel','hotel','aparthotel')
  AND NOT EXISTS(SELECT 1 FROM room_units r WHERE r.lead_id=p.id OR r.property_id=p.id)),
 rooms AS (SELECT leads.id lead,'a10e0000-0000-4000-8009-'||substr(leads.id,29,8)||printf('%04d',k.i) id,k.i FROM leads JOIN k ON k.i<leads.n) SELECT lead,id,i FROM rooms;
INSERT INTO properties(id,owner_id,demo_owner,title,city,district,address,description,price,rooms,capacity,cleaning_minutes,published,created_at,archived_at,own_staff,stay_class,stay_class_by) SELECT r.id,l.owner_id,l.demo_owner,l.title,l.city,l.district,l.address,l.description,l.price,l.rooms,l.capacity,l.cleaning_minutes,0,unixepoch(),NULL,l.own_staff,l.stay_class,l.stay_class_by FROM demo_rooms_0115 r JOIN properties l ON l.id=r.lead;
INSERT INTO property_details(property_id,details,photos,version,revision,updated_at) SELECT r.id,l.details,l.photos,l.version,l.revision,unixepoch() FROM demo_rooms_0115 r JOIN property_details l ON l.property_id=r.lead;
INSERT INTO property_locations(property_id,longitude,latitude,source,address_fingerprint,version,updated_at) SELECT r.id,l.longitude,l.latitude,l.source,l.address_fingerprint,l.version,unixepoch() FROM demo_rooms_0115 r JOIN property_locations l ON l.property_id=r.lead;
INSERT INTO property_policies(property_id,hourly_price,min_hours,nightly_price,checkin_minutes,checkout_minutes,deposit,house_rules,auto_confirm,cleaning_fee,cleaning_budget,version,revision,updated_at,max_discount_percent,minimum_rate,repair_budget,auto_extension,max_extension_hours,mandate_until,escalation_contact,auto_assign,included_guests,extra_guest_price,prep_minutes,prepay_percent,repeat_discount,venue_hours) SELECT r.id,l.hourly_price,l.min_hours,l.nightly_price,l.checkin_minutes,l.checkout_minutes,l.deposit,l.house_rules,l.auto_confirm,l.cleaning_fee,l.cleaning_budget,l.version,l.revision,unixepoch(),l.max_discount_percent,l.minimum_rate,l.repair_budget,l.auto_extension,l.max_extension_hours,l.mandate_until,l.escalation_contact,l.auto_assign,l.included_guests,l.extra_guest_price,l.prep_minutes,l.prepay_percent,l.repeat_discount,l.venue_hours FROM demo_rooms_0115 r JOIN property_policies l ON l.property_id=r.lead;
INSERT INTO property_operations(property_id,readiness,active_booking_id,version,note,updated_at) SELECT r.id,'ready',NULL,1,'',unixepoch() FROM demo_rooms_0115 r;
INSERT INTO property_staff(property_id,staff_id,owner_id,created_at) SELECT r.id,l.staff_id,l.owner_id,unixepoch() FROM demo_rooms_0115 r JOIN property_staff l ON l.property_id=r.lead;
INSERT INTO room_units(property_id,lead_id,created_at) SELECT r.id,r.lead,unixepoch()+r.i FROM demo_rooms_0115 r;
UPDATE properties SET published=1 WHERE id IN (SELECT r.id FROM demo_rooms_0115 r JOIN properties l ON l.id=r.lead WHERE l.published=1);
DROP TABLE demo_rooms_0115;
