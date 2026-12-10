-- Тестовые участники и «Бесплатно до 50 000 участников» (решения Дулата 2026-12-10, lib/synthetic.ts).
-- profiles.synthetic=1 ставит только workflow synthetic-users.yml (через wrangler, не через приложение).
ALTER TABLE profiles ADD COLUMN synthetic INTEGER NOT NULL DEFAULT 0;
CREATE INDEX profiles_synthetic ON profiles(synthetic);
-- Пока настоящих участников меньше этого числа, комиссии и сборы пишутся бесплатными (0 — порог выключен).
ALTER TABLE platform_billing ADD COLUMN free_until_users INTEGER NOT NULL DEFAULT 50000;
-- «Закрытый мир»: бронь, отклик, назначение, постоянный исполнитель и свой персонал только внутри одного мира.
CREATE TRIGGER synthetic_booking_world BEFORE INSERT ON bookings
WHEN COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.guest_id),0)<>COALESCE((SELECT synthetic FROM profiles WHERE id=(SELECT owner_id FROM properties WHERE id=NEW.property_id)),0)
BEGIN SELECT RAISE(ABORT,'synthetic_world'); END;
CREATE TRIGGER synthetic_application_world BEFORE INSERT ON applications
WHEN COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.user_id),0)<>COALESCE((SELECT synthetic FROM profiles WHERE id=(SELECT owner_id FROM cleaning_jobs WHERE id=NEW.job_id)),0)
BEGIN SELECT RAISE(ABORT,'synthetic_world'); END;
CREATE TRIGGER synthetic_assignment_world BEFORE UPDATE OF assigned_to ON cleaning_jobs
WHEN NEW.assigned_to IS NOT NULL AND COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.assigned_to),0)<>COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.owner_id),0)
BEGIN SELECT RAISE(ABORT,'synthetic_world'); END;
CREATE TRIGGER synthetic_assignment_world_insert BEFORE INSERT ON cleaning_jobs
WHEN NEW.assigned_to IS NOT NULL AND COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.assigned_to),0)<>COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.owner_id),0)
BEGIN SELECT RAISE(ABORT,'synthetic_world'); END;
CREATE TRIGGER synthetic_regular_world BEFORE INSERT ON regular_cleaners
WHEN COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.cleaner_id),0)<>COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.owner_id),0)
BEGIN SELECT RAISE(ABORT,'synthetic_world'); END;
CREATE TRIGGER synthetic_staff_world BEFORE INSERT ON property_staff
WHEN COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.staff_id),0)<>COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.owner_id),0)
BEGIN SELECT RAISE(ABORT,'synthetic_world'); END;
-- Деньги уборки: тестовые не пишут комиссий; до порога участников всё бесплатно.
DROP TRIGGER IF EXISTS cleaning_completed_money;
CREATE TRIGGER cleaning_completed_money AFTER UPDATE OF status ON cleaning_jobs
WHEN NEW.status='completed' AND OLD.status<>'completed' AND NEW.assigned_to IS NOT NULL
 AND EXISTS(SELECT 1 FROM properties WHERE id=NEW.property_id AND demo_owner IS NULL)
 AND COALESCE((SELECT synthetic FROM profiles WHERE id=NEW.owner_id),0)=0
BEGIN
 INSERT OR IGNORE INTO cleaning_commissions(job_id,owner_id,cleaner_id,property_id,fee,rate_bp,amount,pair,mode,created_at)
 SELECT NEW.id,NEW.owner_id,NEW.assigned_to,NEW.property_id,NEW.fee,x.rate,
  CASE WHEN x.pair=1 AND x.cap>0 THEN MIN(x.raw,MAX(0,x.cap-COALESCE((SELECT SUM(amount) FROM cleaning_commissions c WHERE c.owner_id=NEW.owner_id AND c.cleaner_id=NEW.assigned_to AND c.pair=1 AND c.mode=x.mode
   AND c.created_at>=CAST(strftime('%s',date('now','+5 hours','start of month')) AS INTEGER)-18000),0))) ELSE x.raw END,
  x.pair,x.mode,CAST(strftime('%s','now') AS INTEGER)
 FROM (SELECT y.*,CASE WHEN y.fresh=1 THEN 0 ELSE MIN(NEW.fee,MAX(y.least,(NEW.fee*y.rate+5000)/10000)) END raw FROM (
  SELECT CASE WHEN p.home=1 THEN s.home_rate_bp WHEN p.pair=1 THEN s.pair_rate_bp ELSE s.cleaning_rate_bp END rate,CASE WHEN p.home=1 THEN s.home_min_fee ELSE 0 END least,s.pair_month_cap cap,p.pair,
   CASE WHEN s.enabled=1 AND s.starts_at<=CAST(strftime('%s','now') AS INTEGER) THEN 'charged' ELSE 'shadow' END mode,
   CASE WHEN s.enabled=1 AND (COALESCE((SELECT free_until_users FROM platform_billing WHERE id='global'),0)>(SELECT COUNT(*) FROM profiles WHERE synthetic=0)) THEN 1 WHEN s.enabled=1 AND MAX(s.starts_at,COALESCE((SELECT MIN(created_at) FROM properties WHERE owner_id=NEW.owner_id AND demo_owner IS NULL),0))+s.free_days*86400>CAST(strftime('%s','now') AS INTEGER) THEN 1 ELSE 0 END fresh
  FROM platform_billing s,(SELECT EXISTS(SELECT 1 FROM regular_cleaners WHERE property_id=NEW.property_id AND cleaner_id=NEW.assigned_to) pair,
   EXISTS(SELECT 1 FROM property_details WHERE property_id=NEW.property_id AND json_extract(details,'$.type')='home') home) p WHERE s.id='global') y) x
 WHERE NEW.fee>0;
 INSERT OR IGNORE INTO service_fees(id,user_id,role,kind,ref_id,property_id,amount,mode,created_at)
 SELECT lower(hex(randomblob(16))),NEW.assigned_to,'cleaner','cleaning',NEW.id,NEW.property_id,MIN(NEW.fee,(NEW.fee*x.rate+5000)/10000),x.mode,CAST(strftime('%s','now') AS INTEGER)
 FROM (SELECT s.cleaner_rate_bp rate,CASE WHEN s.plan_charge=0 THEN 'shadow'
   WHEN (COALESCE((SELECT free_until_users FROM platform_billing WHERE id='global'),0)>(SELECT COUNT(*) FROM profiles WHERE synthetic=0)) THEN 'free'
   WHEN COALESCE((SELECT MIN(f.created_at) FROM service_fees f WHERE f.user_id=NEW.assigned_to AND f.kind='cleaning' AND f.mode<>'shadow'),CAST(strftime('%s','now') AS INTEGER))+s.free_days*86400>CAST(strftime('%s','now') AS INTEGER) THEN 'free'
   ELSE 'charged' END mode FROM platform_billing s WHERE s.id='global') x
 WHERE x.rate>0 AND NEW.fee>0
  AND NOT EXISTS(SELECT 1 FROM autopilot_plans ap WHERE ap.user_id=NEW.assigned_to AND ap.role='cleaner' AND ap.tier='all' AND ap.status IN ('trial','active','grace'))
  AND NOT EXISTS(SELECT 1 FROM property_staff WHERE property_id=NEW.property_id AND staff_id=NEW.assigned_to);
END;
