-- «Проверки администратора» (2026-12-01): how the administrator knows a photo of an ID or of a document of the right
-- to let is real. side: which photo of the ID it is (front, back, selfie with the ID in the hand); source: taken with the
-- app's camera or chosen from the gallery (old app versions send nothing); print: the 64-bit difference hash
-- (lib/photo-print.ts), kept after the check so the same picture sent by someone else is noticed; ai: what the AI helper
-- said when the administrator asked it to look (JSON, empty until asked).
ALTER TABLE identity_docs ADD COLUMN side TEXT NOT NULL DEFAULT '' CHECK(side IN ('','front','back','selfie'));
ALTER TABLE identity_docs ADD COLUMN source TEXT NOT NULL DEFAULT '' CHECK(source IN ('','camera','gallery'));
ALTER TABLE identity_docs ADD COLUMN print TEXT NOT NULL DEFAULT '';
ALTER TABLE identity_docs ADD COLUMN ai TEXT NOT NULL DEFAULT '';
ALTER TABLE property_right_docs ADD COLUMN source TEXT NOT NULL DEFAULT '' CHECK(source IN ('','camera','gallery'));
ALTER TABLE property_right_docs ADD COLUMN print TEXT NOT NULL DEFAULT '';
ALTER TABLE property_right_docs ADD COLUMN ai TEXT NOT NULL DEFAULT '';
