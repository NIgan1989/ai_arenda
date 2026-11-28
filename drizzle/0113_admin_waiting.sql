-- «Ждут вас» of the platform administrator (lib/admin-waiting.ts, 2026-11-28).
-- «Понятно» on an autopilot signal: the signal leaves the list and the count, the notice itself stays.
CREATE TABLE admin_signal_done (
 user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
 done_at INTEGER NOT NULL,
 PRIMARY KEY(user_id,notification_id)
);
-- The administrator's notices belong to no role, so the role-matched push (0101_native_push.sql) skipped them and
-- they went only to Telegram. Now they go to the administrator's phone too: one message per signed-in app,
-- through the device row of that app's latest role. The morning digest stays in Telegram.
CREATE TRIGGER notification_native_push_admin AFTER INSERT ON notifications WHEN NEW.dedupe LIKE 'admin:%' AND NEW.dedupe NOT LIKE 'admin:digest:%' BEGIN
 INSERT OR IGNORE INTO native_push_deliveries(id,device_id,notification_id,available_at,created_at)
 SELECT lower(hex(randomblob(16))),d.id,NEW.id,NEW.created_at,NEW.created_at
 FROM native_push_devices d JOIN auth_mobile_sessions a ON a.hash=d.session_hash AND a.user_id=d.user_id
 JOIN auth_accounts c ON c.id=a.user_id AND c.credential_version=a.credential_version
 WHERE d.user_id=NEW.user_id AND a.expires_at>unixepoch()
  AND d.id=(SELECT x.id FROM native_push_devices x WHERE x.session_hash=d.session_hash AND x.user_id=d.user_id ORDER BY x.updated_at DESC,x.id LIMIT 1);
END;
