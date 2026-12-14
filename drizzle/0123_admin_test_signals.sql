-- Сигналы админу по тестовым участникам (тред «Проверить сигналы админу о невыезде гостей», 2026-12-14, выбор Дулата
-- «Помечать „Тест“ и без пуша»). Уведомление админа 'admin:<вид>:<id>:…' про бронь, уборку, объект, заявку на проверку
-- или участника тестового мира (profiles.synthetic=1, lib/synthetic.ts) получает в начале текста «Тест · », не уходит
-- пушем в приложение и в Telegram и не входит в «Ждут вас» (lib/admin-waiting.ts). Сам сигнал остаётся в админке.
-- Мир узнаётся по владельцу объекта: триггеры 0121 не дают брони или уборке пересечь границу миров.
CREATE TRIGGER notification_admin_test AFTER INSERT ON notifications WHEN NEW.dedupe LIKE 'admin:%' AND NEW.body NOT LIKE 'Тест · %' AND EXISTS(SELECT 1 FROM (SELECT substr(substr(NEW.dedupe,7+instr(substr(NEW.dedupe,7),':')),1,instr(substr(NEW.dedupe,7+instr(substr(NEW.dedupe,7),':')),':')-1) x) k JOIN profiles u ON u.synthetic=1 AND (u.id=k.x
   OR u.id=(SELECT owner_id FROM properties WHERE id=k.x)
   OR u.id=(SELECT p.owner_id FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.id=k.x)
   OR u.id=(SELECT owner_id FROM cleaning_jobs WHERE id=k.x)
   OR u.id=(SELECT user_id FROM participant_reviews WHERE id=k.x))) BEGIN
 UPDATE notifications SET body='Тест · '||NEW.body WHERE id=NEW.id;
END;
DROP TRIGGER notification_outbox_admin;
CREATE TRIGGER notification_outbox_admin AFTER INSERT ON notifications WHEN NEW.dedupe LIKE 'admin:%' AND NOT EXISTS(SELECT 1 FROM (SELECT substr(substr(NEW.dedupe,7+instr(substr(NEW.dedupe,7),':')),1,instr(substr(NEW.dedupe,7+instr(substr(NEW.dedupe,7),':')),':')-1) x) k JOIN profiles u ON u.synthetic=1 AND (u.id=k.x
   OR u.id=(SELECT owner_id FROM properties WHERE id=k.x)
   OR u.id=(SELECT p.owner_id FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.id=k.x)
   OR u.id=(SELECT owner_id FROM cleaning_jobs WHERE id=k.x)
   OR u.id=(SELECT user_id FROM participant_reviews WHERE id=k.x))) BEGIN
 INSERT OR IGNORE INTO delivery_outbox(id,notification_id,user_id,role,channel,available_at,created_at)
 SELECT lower(hex(randomblob(16))),NEW.id,NEW.user_id,c.role,'telegram',NEW.created_at,NEW.created_at FROM delivery_channels c
 WHERE c.user_id=NEW.user_id AND c.channel='telegram' AND c.enabled=1 AND c.verified_at IS NOT NULL
 ORDER BY CASE c.role WHEN 'owner' THEN 0 WHEN 'guest' THEN 1 ELSE 2 END LIMIT 1;
END;
DROP TRIGGER notification_native_push_admin;
CREATE TRIGGER notification_native_push_admin AFTER INSERT ON notifications WHEN NEW.dedupe LIKE 'admin:%' AND NEW.dedupe NOT LIKE 'admin:digest:%' AND NOT EXISTS(SELECT 1 FROM (SELECT substr(substr(NEW.dedupe,7+instr(substr(NEW.dedupe,7),':')),1,instr(substr(NEW.dedupe,7+instr(substr(NEW.dedupe,7),':')),':')-1) x) k JOIN profiles u ON u.synthetic=1 AND (u.id=k.x
   OR u.id=(SELECT owner_id FROM properties WHERE id=k.x)
   OR u.id=(SELECT p.owner_id FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.id=k.x)
   OR u.id=(SELECT owner_id FROM cleaning_jobs WHERE id=k.x)
   OR u.id=(SELECT user_id FROM participant_reviews WHERE id=k.x))) BEGIN
 INSERT OR IGNORE INTO native_push_deliveries(id,device_id,notification_id,available_at,created_at)
 SELECT lower(hex(randomblob(16))),d.id,NEW.id,NEW.created_at,NEW.created_at
 FROM native_push_devices d JOIN auth_mobile_sessions a ON a.hash=d.session_hash AND a.user_id=d.user_id
 JOIN auth_accounts c ON c.id=a.user_id AND c.credential_version=a.credential_version
 WHERE d.user_id=NEW.user_id AND a.expires_at>unixepoch()
  AND d.id=(SELECT x.id FROM native_push_devices x WHERE x.session_hash=d.session_hash AND x.user_id=d.user_id ORDER BY x.updated_at DESC,x.id LIMIT 1);
END;
-- Уже пришедшие сигналы по тестовым броням и участникам: та же пометка, чтобы ушли из «Ждут вас».
UPDATE notifications SET body='Тест · '||body WHERE dedupe LIKE 'admin:%' AND body NOT LIKE 'Тест · %' AND EXISTS(SELECT 1 FROM (SELECT substr(substr(notifications.dedupe,7+instr(substr(notifications.dedupe,7),':')),1,instr(substr(notifications.dedupe,7+instr(substr(notifications.dedupe,7),':')),':')-1) x) k JOIN profiles u ON u.synthetic=1 AND (u.id=k.x
   OR u.id=(SELECT owner_id FROM properties WHERE id=k.x)
   OR u.id=(SELECT p.owner_id FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.id=k.x)
   OR u.id=(SELECT owner_id FROM cleaning_jobs WHERE id=k.x)
   OR u.id=(SELECT user_id FROM participant_reviews WHERE id=k.x)));
-- Их доставки, которые ещё стоят в очереди (тихие часы, повтор у провайдера), отменяются: помеченное «без пуша» не приходит.
UPDATE delivery_outbox SET status='cancelled',last_error='test-signal' WHERE status='pending' AND notification_id IN (SELECT id FROM notifications WHERE dedupe LIKE 'admin:%' AND body LIKE 'Тест · %');
UPDATE native_push_deliveries SET status='dead',last_error='test-signal' WHERE status='pending' AND notification_id IN (SELECT id FROM notifications WHERE dedupe LIKE 'admin:%' AND body LIKE 'Тест · %');
