# Instagram напрямую

Публикация в @aiqonaq идёт из GitHub Actions (`.github/workflows/instagram.yml`, скрипт `scripts/instagram/publish.mjs`) через официальный Instagram API, без Metricool и его лимита 20 постов в месяц. Лимит Instagram: 100 публикаций за сутки.

Как выложить:
1. Видео (mp4, 9:16, H.264, до 15 мин) положить в `media/`, или дать ссылку https.
2. Создать `posts/ГГГГ-ММ-ДД-тема.json`:
   ```json
   { "type": "REELS", "media": "marketing/instagram/media/predoplata.mp4", "caption": "Текст подписи", "at": "2026-12-12T11:00:00+05:00" }
   ```
   `type`: `REELS`, `IMAGE` (jpg) или `STORIES`. `at` необязательно, не дальше 5,5 ч от пуша.
3. Запушить в ветку `claude/**` или `marketing/**`. Итог — в сводке запуска workflow «Instagram (прямая публикация)».

Повтор с той же подписью пропускается. Остановить всё: переменная репозитория `IG_PAUSE=1`.
Токен: секрет `IG_ACCESS_TOKEN` (живёт 60 дней, по понедельникам workflow проверяет и продлевает его; если Instagram выдаст новый, в сводке будет просьба обновить секрет).
