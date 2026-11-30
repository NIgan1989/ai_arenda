-- «Условия» исполнителя (2026-11-30, lib/cleaner-terms.ts): расстояние от точки исполнителя вместо районов, вид объекта
-- и его размер. radius_km 0: весь город. Точка округлена до сотен метров и хранится только вместе с расстоянием.
-- kinds: пустой список значит любой вид. sizes: 1 до двух комнат, 2 от трёх, 3 любой размер.
ALTER TABLE cleaner_autopilot ADD COLUMN radius_km INTEGER NOT NULL DEFAULT 0 CHECK(radius_km BETWEEN 0 AND 100);
ALTER TABLE cleaner_autopilot ADD COLUMN home_longitude REAL CHECK(home_longitude IS NULL OR home_longitude BETWEEN -180 AND 180);
ALTER TABLE cleaner_autopilot ADD COLUMN home_latitude REAL CHECK(home_latitude IS NULL OR home_latitude BETWEEN -85 AND 85);
ALTER TABLE cleaner_autopilot ADD COLUMN kinds TEXT NOT NULL DEFAULT '[]';
ALTER TABLE cleaner_autopilot ADD COLUMN sizes INTEGER NOT NULL DEFAULT 3 CHECK(sizes BETWEEN 1 AND 3);
