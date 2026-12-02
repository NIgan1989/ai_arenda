-- An owner's own listing sent into the chat with a guest (2026-12-02): the guest did not like this place, the owner shows
-- another one of theirs. listing_id is the id of the property; the card itself (photo, title, price) is read fresh on
-- every read, so an unpublished place stops showing. Empty for every other message.
ALTER TABLE discussion_messages ADD COLUMN listing_id TEXT NOT NULL DEFAULT '';
