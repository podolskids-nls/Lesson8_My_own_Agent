"""CLI: семантический поиск по RAG (урок 7) без финального ответа LLM."""

from __future__ import annotations

import io
import sys
from pathlib import Path

# Ensure UTF-8 output regardless of Windows console encoding
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

LESSON7_DIR = Path(__file__).resolve().parent.parent / "Lesson_7_client_for_LLM_RAG"
sys.path.insert(0, str(LESSON7_DIR))

from dotenv import load_dotenv

load_dotenv(LESSON7_DIR / ".env")
load_dotenv(Path(__file__).resolve().parent / ".env")

from rag import format_context, rerank_chunks, retrieve_chunks


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: rag_search.py <query>", file=sys.stderr)
        sys.exit(1)

    query = " ".join(sys.argv[1:]).strip()
    if not query:
        print("Пустой запрос", file=sys.stderr)
        sys.exit(1)

    chunks = retrieve_chunks(query)
    ranked = rerank_chunks(query, chunks, top_k=5)
    print(format_context(ranked))


if __name__ == "__main__":
    main()
