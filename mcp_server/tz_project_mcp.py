"""Локальный MCP-сервер проекта ТЗ (ChromaDB + input/)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import chromadb
from dotenv import load_dotenv
from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings

LESSON7_DIR = Path(__file__).resolve().parent.parent.parent / "Lesson_7_client_for_LLM_RAG"
INPUT_DIR = LESSON7_DIR / "input"
COLLECTION_NAME = "rag_documents"

load_dotenv(LESSON7_DIR / ".env")

mcp = FastMCP(
    "tz-project",
    host="0.0.0.0",
    port=8765,
    transport_security=TransportSecuritySettings(
        enable_dns_rebinding_protection=False,
        allowed_hosts=["*"],
    ),
)


def _get_collection():
    client = chromadb.HttpClient(host="localhost", port=8000)
    return client.get_or_create_collection(COLLECTION_NAME)


@mcp.tool()
def get_index_status() -> str:
    """Возвращает статус векторного индекса ТЗ в ChromaDB."""
    try:
        collection = _get_collection()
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


@mcp.tool()
def list_project_documents() -> str:
    """Список файлов документов проекта в папке input/."""
    if not INPUT_DIR.exists():
        return json.dumps({"files": [], "status": "input_dir_missing"}, ensure_ascii=False)
    files = sorted(p.name for p in INPUT_DIR.iterdir() if p.is_file())
    return json.dumps({"files": files, "count": len(files)}, ensure_ascii=False)


@mcp.tool()
def filter_chunks_by_keyword(keyword: str) -> str:
    """Найти до 5 чанков в ChromaDB, содержащих ключевое слово."""
    limit = 5
    keyword = keyword.strip()
    if not keyword:
        return json.dumps({"error": "keyword is required"}, ensure_ascii=False)
    try:
        collection = _get_collection()
        result = collection.get(limit=min(500, collection.count()), include=["documents", "metadatas"])
        hits = []
        for doc, meta in zip(result["documents"], result["metadatas"]):
            if keyword.lower() not in doc.lower():
                continue
            hits.append(
                {
                    "source": meta.get("source", "?"),
                    "chunk_index": meta.get("chunk_index", "?"),
                    "preview": doc[:300],
                }
            )
            if len(hits) >= limit:
                break
        return json.dumps({"keyword": keyword, "hits": hits, "count": len(hits)}, ensure_ascii=False)
    except Exception as exc:
        return json.dumps({"status": "error", "message": str(exc)}, ensure_ascii=False)


if __name__ == "__main__":
    print("MCP tz-project on http://127.0.0.1:8765/sse", file=sys.stderr)
    mcp.run(transport="sse")
