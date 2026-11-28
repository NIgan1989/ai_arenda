-- Swipe on a row of the list of chats in the app (2026-11-28): each participant pins, archives or deletes a chat only
-- for themselves. cleared_seq: the messages up to it are hidden for this person; the chat shows again after a new one.
ALTER TABLE discussion_visits ADD COLUMN pinned_at INTEGER;
ALTER TABLE discussion_visits ADD COLUMN shelved_at INTEGER;
ALTER TABLE discussion_visits ADD COLUMN cleared_seq INTEGER;
