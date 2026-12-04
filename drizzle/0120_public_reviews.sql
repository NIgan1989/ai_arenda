-- Review texts shown to other guests on the place page (2026-12-04). Only reviews written after the guest was told so
-- («Текст увидят владелец и другие гости») get public=1; older texts stay with the owner. No names are shown.
ALTER TABLE stay_reviews ADD COLUMN public INTEGER NOT NULL DEFAULT 0;
