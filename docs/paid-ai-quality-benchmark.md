## Контроль расходов на проверки ИИ

Автоматический бюджет — 0 ₽. Запускать платную проверку можно только по отдельному запросу владельца, вне CI. Рабочие заказы не используют этот механизм.

Для ручного запуска нужен один общий постоянный каталог /var/lib/ai-qa для «Граней» и «Оракула». Подключайте один и тот же каталог хоста только в отдельный тестовый контейнер. Не используйте временные копии. Каталог заранее создаёт администратор с правами на запись для пользователя тестов. Отсутствие каталога блокирует запуск. Для разных серверов без общего тома лимит не объединяется.

QA_CONFIRM=10-RUB резервирует один из трёх слотов на сутки UTC через эксклюзивное создание файла. Резерв в 10 ₽ не возвращается даже при ошибке. До двух обращений к модели за запуск. В журнале JSONL сохраняются сайт, продукт, модель, оценка без скидки за кэш и токены при наличии usage. Текст и ключи в журнал не пишутся.

Это локальный лимит по оценке, не лимит биллинга провайдера. Для DeepSeek Flash приняты 0,30 ₽ за тысячу входящих и 0,50 ₽ за тысячу выходящих токенов. Перед сменой тарифа пересмотрите ставки. Верхняя оценка учитывает размер JSON в байтах плюс 512 и весь max_tokens. Обходные запросы вне этих команд не учитываются.

Используйте qa-ai.mjs --offline для шести профилей и --products --offline для 13 сценариев. Ручная выборка — --manual full, --manual friends или --manual pair с отдельными QA_API_KEY и QA_FOLDER_ID. Проверяется один синтетический пример DeepSeek. Старые команды --compare и --products без --offline заблокированы.

## История до отключения платных прогонов

Приведённые ниже команды устарели.

# Платный разбор: критерии сравнения моделей

После деплоя точного SHA workflow Live AI quality QA выполняет одинаковый набор
синтетических профилей и запросов (full, portrait, life) для baseline и кандидатов.
Ключи не выгружаются, реальные покупатели не участвуют. Сравнительный прогон не изменяет настройку модели.
Лимит сравнения: 3 попытки на часть, 60 секунд на запрос. Это отдельный QA-бюджет,
а не изменение лимитов рабочего генератора.

Артефакт live-ai-quality-qa содержит JSONL с текстами, числом вызовов, временем,
источником, диагностикой отклонений и статусом каждой модели. Недоступный кандидат
не считается успешным. Кандидат без 24/24 AI-разделов не может быть рекомендован к переходу.

## Редакторская оценка (10 баллов, вручную по каждому профилю)

| Критерий | 0 | 1 | 2 |
|---|---|---|---|
| Точность | противоречия баллам, биография | нет явных ошибок, но слишком широкие выводы | корректные уровни, неопределённость, границы интерпретации |
| Индивидуальность | универсальный текст | часть советов связана с баллами | заметно разные действия для разных уровней и сочетаний |
| Применимость | общие призывы | часть шагов конкретна | действие в ситуации, наблюдаемый критерий и естественные реплики |
| Редакторское качество | повторы, родовые формы, штампы | отдельные шероховатости | ясный, тёплый, естественный текст без повторов и категоричности |
| Целостность | разделы противоречат друг другу | отдельные дубли или слабая связность | профиль, риски, рекомендации и карточки дополняют друг друга |

Цель: не ниже 9/10 для каждого профиля, без ошибки в первом критерии.
Оценка не равна успешному прохождению схемы. Сохранить примеры дефектов и пояснения,
не выставлять балл до чтения фактических ответов. Если кандидат недоступен,
указать это, не выставлять оценку по рекламным сведениям.

Visual job после завершения live job (даже при неуспешном общем gate) загружает тот же JSONL, заполняет изолированную
БД исключительно синтетическими данными, проверяет текст на 390 и 1440 px,
отсутствие горизонтального переполнения и JS-ошибок, сохраняет скриншоты и PDF памятки.
Вручную просмотреть артефакт paid-atlas-live-visual-qa, в том числе переносы строк и
карточки. Без проверки оплаты.


## DeepSeek pilot / expanded QA

- `PAID_AI_MODEL=deepseek` (worker only, AI_PROVIDER=yandex) selects DeepSeek V4.1 Flash for full/portrait/life. After review of PR 261 it is also the default for Yandex when the flag is absent. Reserve remains YandexGPT. Rollback: set `PAID_AI_MODEL=default` explicitly on the worker and restart; removing the flag now selects DeepSeek. An existing explicit `default` continues to override the new default.
- Six synthetic score profiles per model; DeepSeek also repeats mixed and borderline. Success gate: 24 AI sections, no fallback. Baseline result stays visible independently. Visual job renders the candidate across six profiles on 390/1440px and exports the memo PDF. No actual payments or user records.
- Yandex AI Studio synchronous tariff checked 2026-12-28: DeepSeek V4.1 Flash 0.30 RUB/1000 input tokens, 0.50 RUB/1000 output tokens (cached input 0.075 RUB/1000). QA reports conservative uncached estimate using returned usage, including retries where usage is present; incomplete coverage is explicitly flagged. It is not an invoice. Source: https://yandex.cloud/ru/docs/ai-studio/pricing
- Review the resulting text manually for factual accuracy, personal relevance, natural Russian, non-repetition and actionable usefulness. A successful schema check alone does not establish a 9/10 quality score.

## Pilot iteration after PR 258

Previous live run: 22/24 AI sections, 51 requests, 8 profiles, 73.8047 RUB without cache discount. DeepSeek low reasoning level is an experiment (Yandex AI Studio Completions reasoning_effort; documented support for DeepSeek V4.1 Flash). Token cap unchanged. Truncated/empty answers remain failures; record provider usage even for rejected replies. Compare first-pass sections, complete profiles and conservative plus reported-cache cost with the previous run. No change to live customer model or payment.

Visual QA runs even when the live candidate gate fails: only complete, validated live profiles are rendered and coverage is logged. Zero eligible profiles is a failed visual run. The synthetic-only accepted texts are printed in an explicit editorial log step, never production user reports or rejected raw model text. Review real accepted outputs before rating 9/10.

## Atlas default and separate product review

PR 261 live run: DeepSeek accepted 24/24 sections first pass, 8/8 profiles, 32 calls. Mean per complete atlas 29.34 s and 3.54 RUB uncached (2.85 RUB estimated with reported cache). Visual QA passed 14 checks; manual editorial review 8.8/10. The production atlas default is now DeepSeek for Yandex-configured workers unless explicitly overridden. Reserve stays YandexGPT after two unsuccessful primary attempts. No change to paid access, payments, chapters, pair or friends routing.

The separate `Paid products quality QA` workflow compares the existing production writer against DeepSeek, 13 cases per model: four chapters on two synthetic profiles, pair on three combinations (similar, contrasting, neutral), friends on two profiles. It uses the deployed chapter-format switch and generators, reports actual accepted text, fallback, per-case time, calls, retries and reported DeepSeek token cost; no user records, DB or payment access. Offline QA validates all 13 fallback schemas with zero calls. The separate live run is intentionally red if either model fails any case; partial output remains available for editorial review. The workflow does not change routing for these products. Trigger manually only when a new comparison is needed.


## Pair and friends rollout / chapter editorial pass

PR 262: DeepSeek accepted 13/13 cases, 7/13 first pass, 37 calls, estimated 70.68 RUB uncached (60.95 with reported cache); reference YandexGPT accepted 12/13 with 135 calls. Atlas remains unchanged. With existing PAID_AI_MODEL=deepseek/default-unset on Yandex, pair and friends now use the same primary and reserve selection as the atlas (two primary attempts, then normal reserve attempts). Explicit PAID_AI_MODEL=default rolls back all these routes. Chapters still use the reference writer; new editorial instructions target natural Russian, neutral profiles, evidence boundaries, and varied concrete actions. No payment or entitlement changes.

The next live run compares all 13 cases for both models. The mandatory gate covers the actual primary routing and all DeepSeek candidate cases; reference pair/friends results are diagnostic when DeepSeek is active. Logs show the active chapter and pair/friends writers, and accepted synthetic texts. Review actual complete reports in browser/PDF before assigning a quality score or switching chapter routing. No automatic live QA on PR branches or customer data access.
