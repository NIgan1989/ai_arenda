-- The test halls and cafes of the service (id a10e0000-0000-4000-8001-…, 2026-11-29) were saved before a hall was sold
-- by the guest: their price stood for the whole hall, so a hall for 150 guests cost 9 000 ₸. Their old price becomes the
-- price per guest, with the least order of a hall 50 guests and of a cafe 15 (lib/rental-policy.ts hallRate).
-- Real places are not touched: their owners set the price per guest in the form (lib/listing-edit.ts).
UPDATE property_policies SET
 extra_guest_price=(SELECT p.price FROM properties p WHERE p.id=property_policies.property_id),
 included_guests=CASE (SELECT json_extract(d.details,'$.type') FROM property_details d WHERE d.property_id=property_policies.property_id) WHEN 'banquet' THEN 50 ELSE 15 END,
 version=version+1,updated_at=unixepoch()
WHERE property_id LIKE 'a10e0000-0000-4000-8001-%' AND extra_guest_price=0
 AND (SELECT json_extract(d.details,'$.type') FROM property_details d WHERE d.property_id=property_policies.property_id) IN ('banquet','cafe');
UPDATE properties SET price=(SELECT pp.extra_guest_price*pp.included_guests FROM property_policies pp WHERE pp.property_id=properties.id)
WHERE id LIKE 'a10e0000-0000-4000-8001-%'
 AND (SELECT json_extract(d.details,'$.type') FROM property_details d WHERE d.property_id=properties.id) IN ('banquet','cafe')
 AND (SELECT pp.extra_guest_price FROM property_policies pp WHERE pp.property_id=properties.id)>0;
