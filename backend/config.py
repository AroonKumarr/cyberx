"""
Shared Configuration for ConversX Microservices
================================================

Centralizes environment variable loading for all services.
On Railway, these are set as service variables.
Locally, they're loaded from the .env file.
"""

import os

try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

# --- External API Keys ---
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
OPENAI_PROJECT_ID = os.getenv("OPENAI_PROJECT_ID")
QDRANT_URL = os.getenv("QDRANT_URL")
QDRANT_API_KEY = os.getenv("QDRANT_API_KEY")
QDRANT_COLLECTION = os.getenv("QDRANT_COLLECTION", "rag-embeddings")

# --- Internal Microservice Routing ---
# On Railway, these are set to internal URLs like http://service-name.railway.internal:PORT
# Locally, they default to localhost ports.
STT_URL = os.getenv("STT_SERVICE_URL", "http://localhost:8001")
TTS_URL = os.getenv("TTS_SERVICE_URL", "http://localhost:8002")
RAG_URL = os.getenv("RAG_SERVICE_URL", "http://localhost:8003")
AGENT_URL = os.getenv("AGENT_SERVICE_URL", "http://localhost:8004")
