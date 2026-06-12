# Lesson 8 — агент (практики 1–3)

Агент по проектному ТЗ: RAG + нативный MCP + Skill (Groq / OpenRouter).

## Запуск

```bash
cd Lesson_8_My_own_agent

node full_agent.mjs all "Опиши структуру сайта и проверь по чеклисту"
node full_agent.mjs rag
node full_agent.mjs mcp
node full_agent.mjs skill
```

## Файлы


| Файл                           | Практика | Назначение                           |
| ------------------------------ | -------- | ------------------------------------ |
| `agent.mjs`                    | 1        | Structured output                    |
| `tools.mjs`                    | 2        | Function calling (кофе)              |
| `full_agent.mjs`               | 3        | RAG + MCP + skill                    |
| `rag_search.py`                | 3        | Мост к RAG урока 7                   |
| `project_tools.py`             | 3        | Статус индекса, список файлов, skill |
| `mcp_server/tz_project_mcp.py` | 3        | Локальный MCP (SSE :8765)            |
| `skills/tz-helper/SKILL.md`    | 3        | Чеклист анализа ТЗ                   |


## Три типа инструментов


| Режим   | Тип в output    | Инструмент                                   | Что делает                    |
| ------- | --------------- | -------------------------------------------- | ----------------------------- |
| `rag`   | `function_call` | `search_knowledge_base`                      | Семантический поиск по ТЗ     |
| `mcp`   | `mcp_call`      | `get_index_status`, `list_project_documents` | ChromaDB статус, файлы input/ |
| `skill` | `function_call` | `read_tz_skill`                              | Читает чеклист из SKILL.md    |


