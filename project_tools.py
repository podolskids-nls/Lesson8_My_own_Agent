"""CLI: операции проекта ТЗ (логика MCP + skill) для function tools."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import chromadb

LESSON7_DIR = Path(__file__).resolve().parent.parent / "Lesson_7_client_for_LLM_RAG"
INPUT_DIR = LESSON7_DIR / "input"
SKILL_FILE = Path(__file__).resolve().parent / "skills" / "tz-helper" / "SKILL.md"
COLLECTION_NAME = "rag_documents"


def cmd_status() -> str:
    try:
        client = chromadb.HttpClient(host="localhost", port=8000)
        collection = client.get_or_create_collection(COLLECTION_NAME)
        count = collection.count()
        return json.dumps(
            {
                "collection": COLLECTION_NAME,
                "chunk_count": count,
                "status": "ok" if count > 0 else "empty",
            },
            ensure_ascii=False,
        )
    except Exception as exc:
        return json.dumps({"status": "error", "message": str(exc)}, ensure_ascii=False)


def cmd_list_docs() -> str:
    if not INPUT_DIR.exists():
        return json.dumps({"files": [], "status": "input_dir_missing"}, ensure_ascii=False)
    files = sorted(p.name for p in INPUT_DIR.iterdir() if p.is_file())
    return json.dumps({"files": files, "count": len(files)}, ensure_ascii=False)


def cmd_read_skill() -> str:
    if not SKILL_FILE.exists():
        return json.dumps({"error": "SKILL.md not found"}, ensure_ascii=False)
    return SKILL_FILE.read_text(encoding="utf-8")


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: project_tools.py <status|list_docs|read_skill>", file=sys.stderr)
        sys.exit(1)
    cmd = sys.argv[1]
    if cmd == "status":
        print(cmd_status())
    elif cmd == "list_docs":
        print(cmd_list_docs())
    elif cmd == "read_skill":
        print(cmd_read_skill())
    else:
        print(json.dumps({"error": f"unknown command: {cmd}"}), ensure_ascii=False)
        sys.exit(1)


if __name__ == "__main__":
    main()
