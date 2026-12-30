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
Токен: секрет `IG_ACCESS_TOKEN`. Приложение Meta «AiQonaq Publisher» (аккаунт разработчика на Facebook Дулата) работает через «единый вход» (Unified login, graph.facebook.com): маркер системного пользователя, срок задаётся в конфигурации (ставим «Никогда»). Получить: Сценарии → Instagram → API setup with Unified login → «Сгенерируйте маркеры доступа». Старый маркер Instagram Login (60 дней) скрипт тоже понимает и продлевает по понедельникам.

## Директ
Читать и отвечать на входящие: `node scripts/instagram/dm.mjs read`, затем `node scripts/instagram/dm.mjs reply ответы.json` (формат в начале скрипта), из рабочей ветки `claude/**`. Запрос к Instagram делает workflow «Instagram (директ)». Репозиторий открытый, поэтому снимок и ответы шифруются; закрытый ключ лежит в файлах проекта (`instagram-inbox/private.pem`), в репозиторий его не класть. Instagram разрешает отвечать только 24 часа после последнего сообщения человека; первыми мы не пишем. Файлы `inbox/*` в main не нужны.
