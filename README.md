# CyberX — AI Agent Platform

<div align="center">

[![Live Demo](https://img.shields.io/badge/🌐%20Live%20Demo-aigilityx.com-22c55e?style=for-the-badge)](https://aigilityx.com)
[![CI](https://github.com/AroonKumarr/CyberX-AI_Agent_Platform/actions/workflows/ci.yml/badge.svg)](https://github.com/AroonKumarr/CyberX-AI_Agent_Platform/actions/workflows/ci.yml)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-18-61dafb?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://typescriptlang.org)
[![Python](https://img.shields.io/badge/Python-3.11-3776ab?style=flat-square&logo=python&logoColor=white)](https://python.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)

**A production-grade AI agent platform with multi-provider LLM routing, voice I/O, RAG knowledge base, and real-time WebSocket streaming — deployed live at [aigilityx.com](https://aigilityx.com)**

[Live Demo](https://aigilityx.com) · [API Docs](https://aigilityx.com/docs) · [Deployment Guide](docs/deployment.md) · [Report Bug](https://github.com/AroonKumarr/CyberX-AI_Agent_Platform/issues)

</div>

---

## What is CyberX?

CyberX is a full-stack AI agent platform built for real deployments. It lets you spin up configurable AI agents that can talk, listen, and search a private knowledge base — all through a modern React interface.

The platform is **live in production** at [aigilityx.com](https://aigilityx.com) as the AI layer powering the AIgilityX sovereign AI ecosystem.

---

## Features

| | Feature | Details |
|---|---|---|
| 🤖 | **Multi-Provider LLM Routing** | Seamlessly routes between OpenAI GPT-4o and Anthropic Claude based on agent config |
| 🎙️ | **Voice Input (STT)** | Real-time speech transcription via OpenAI Whisper |
| 🔊 | **Voice Output (TTS)** | Neural text-to-speech via ElevenLabs with streaming audio |
| 📚 | **RAG Knowledge Base** | Vector-based document retrieval (ChromaDB) for grounded, citable responses |
| ⚡ | **WebSocket Streaming** | Token-by-token response streaming for instant feedback |
| 🧠 | **Conversation Memory** | Per-session message history with configurable context window |
| 🔧 | **Configurable Agents** | Multiple agent personas (General, CISO, Analyst) each with own model + system prompt |
| 🐳 | **Docker-Ready** | Single `docker compose up` runs the full stack |

---

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                     Frontend  (React / TypeScript)            │
│                                                               │
│   ChatWindow   VoiceRecorder   AgentSelector   Dashboard      │
└───────────────────────────┬──────────────────────────────────┘
                            │  REST + WebSocket
┌───────────────────────────▼──────────────────────────────────┐
│                  API Gateway  (FastAPI)                        │
│                                                               │
│     /api/v1/chat    /api/v1/voice    /api/v1/rag              │
│     /ws/chat/{session_id}            /api/v1/agents            │
└────┬──────────────┬────────────────┬──────────────┬──────────┘
     │              │                │              │
┌────▼────┐  ┌──────▼──────┐  ┌─────▼────┐  ┌─────▼─────┐
│  Agent  │  │     RAG     │  │   STT    │  │    TTS    │
│ Module  │  │  Pipeline   │  │ (Whisper)│  │(ElevenLabs│
│         │  │             │  │          │  │     )     │
│ OpenAI  │  │  ChromaDB   │  └──────────┘  └───────────┘
│Anthropic│  │  Embeddings │
└─────────┘  └─────────────┘
                   │
            ┌──────▼──────┐
            │   MongoDB   │
            │(Conversation│
            │  History)   │
            └─────────────┘
```

---

## Project Structure

```
cyberx/
├── backend/                              # Python / FastAPI
│   ├── agent_module/
│   │   ├── agents/
│   │   │   ├── registry.py             # Agent definitions & config
│   │   │   ├── base_agent.py           # Abstract agent base class
│   │   │   ├── ciso_agent.py           # CISO-specialised agent
│   │   │   └── agent_factory.py        # Agent instantiation factory
│   │   ├── conversations/
│   │   │   └── manager.py              # Session history management
│   │   ├── memory/
│   │   │   └── chroma_store.py         # Long-term vector memory
│   │   └── orchestrator.py             # Coordinates agent + RAG + memory
│   ├── rag/
│   │   └── pipeline.py                 # Ingest, embed, retrieve
│   ├── stt/
│   │   └── whisper_client.py           # OpenAI Whisper STT
│   ├── tts/
│   │   └── elevenlabs_client.py        # ElevenLabs TTS (streaming)
│   ├── gateway/
│   │   ├── router.py                   # Combines all sub-routers
│   │   ├── websocket.py                # WebSocket streaming handler
│   │   ├── schemas.py                  # Pydantic request/response models
│   │   └── routes/
│   │       ├── chat.py
│   │       ├── voice.py
│   │       ├── rag.py
│   │       └── agents.py
│   ├── utils/
│   │   ├── config.py                   # Centralised settings (pydantic-settings)
│   │   └── logger.py                   # Structured JSON logging
│   ├── tests/
│   │   ├── test_agent.py
│   │   ├── test_rag.py
│   │   └── test_gateway.py
│   ├── main.py                         # FastAPI app entry point
│   ├── requirements.txt                # Production deps
│   ├── requirements-dev.txt            # Dev deps (pytest, ruff, mypy)
│   ├── Dockerfile
│   └── .env.example
│
├── frontend/                             # React + TypeScript / Vite
│   ├── src/
│   │   ├── components/
│   │   │   ├── chat/                   # ChatWindow, MessageBubble, StreamingResponse
│   │   │   ├── voice/                  # VoiceRecorder, AudioPlayer
│   │   │   ├── agent/                  # AgentSelector, AgentConfig
│   │   │   └── layout/                 # Sidebar, Header
│   │   ├── hooks/                      # useChat, useVoice, useWebSocket
│   │   ├── lib/                        # API client, utils
│   │   ├── pages/                      # Chat, Dashboard, Settings
│   │   ├── store/                      # Zustand global state
│   │   └── types/                      # Shared TypeScript types
│   ├── supabase/                       # Auth + DB migrations
│   ├── Dockerfile
│   └── nginx.conf
│
├── docs/
│   └── deployment.md                   # Self-hosting & cloud deployment guide
│
├── scripts/
│   ├── setup.sh                        # One-command local setup
│   └── seed_rag.py                     # Ingest documents into the knowledge base
│
├── .github/
│   └── workflows/
│       └── ci.yml                      # GitHub Actions CI (tests + lint)
│
├── docker-compose.yml
├── LICENSE
├── .gitignore
└── README.md
```

---

## Tech Stack

### Backend
| Layer | Technology |
|---|---|
| Framework | FastAPI 0.115 + Uvicorn (async) |
| LLM Orchestration | LangChain 0.3 |
| LLM Providers | OpenAI GPT-4o, Anthropic Claude 3.5 Sonnet |
| STT | OpenAI Whisper (`whisper-1`) |
| TTS | ElevenLabs (`eleven_multilingual_v2`) |
| Embeddings | `text-embedding-3-small` (OpenAI) |
| Vector Store | ChromaDB |
| Database | MongoDB (Motor async driver) |
| Validation | Pydantic v2 + pydantic-settings |
| Logging | structlog (JSON in prod, pretty in dev) |
| Testing | pytest + pytest-asyncio |

### Frontend
| Layer | Technology |
|---|---|
| Framework | React 18 + TypeScript |
| Build | Vite |
| Styling | Tailwind CSS + shadcn/ui |
| State | Zustand |
| Auth + DB | Supabase |
| Testing | Vitest |

---

## Quick Start

### Prerequisites
- Python 3.11+
- Node.js 18+
- Git

### 1 — Clone & setup

```bash
git clone https://github.com/AroonKumarr/CyberX-AI_Agent_Platform.git
cd CyberX-AI_Agent_Platform
chmod +x scripts/setup.sh && ./scripts/setup.sh
```

The setup script creates the virtual environment, installs all dependencies, and scaffolds runtime directories.

### 2 — Add your API keys

```bash
# Edit backend/.env
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
ELEVENLABS_API_KEY=...    # optional — disables voice if blank
```

### 3 — Run

```bash
# Terminal 1 — backend
cd backend && source venv/bin/activate && python main.py
# → API at http://localhost:8000
# → Docs at http://localhost:8000/docs

# Terminal 2 — frontend
cd frontend && npm run dev
# → App at http://localhost:5173
```

### Or with Docker

```bash
cp backend/.env.example backend/.env  # fill in your keys
docker compose up --build
# → App at http://localhost:3000
```

---

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/chat` | Send message, get full response |
| `WS` | `/ws/chat/{session_id}` | Streaming response via WebSocket |
| `POST` | `/api/v1/voice/transcribe` | Audio → text (Whisper) |
| `POST` | `/api/v1/voice/synthesize` | Text → audio stream (ElevenLabs) |
| `POST` | `/api/v1/rag/ingest` | Upload a document to the knowledge base |
| `GET` | `/api/v1/rag/search?q=` | Semantic search the knowledge base |
| `DELETE` | `/api/v1/rag/documents/{id}` | Remove a document |
| `GET` | `/api/v1/agents` | List available agent configurations |
| `GET` | `/api/v1/health` | Health check |

Full interactive docs available at `/docs` (Swagger UI) when the server is running.

---

## Running Tests

```bash
cd backend
source venv/bin/activate
pip install -r requirements-dev.txt
pytest tests/ -v
```

```bash
cd frontend
npm run test
```

---

## Deployment

The platform is **live** at [aigilityx.com](https://aigilityx.com).

For self-hosting, see [`docs/deployment.md`](docs/deployment.md) which covers:
- Docker Compose (single-server)
- Railway / Render (backend)
- Vercel (frontend)
- Environment configuration for production

---

## Roadmap

- [x] Multi-provider LLM routing (OpenAI + Anthropic)
- [x] STT via OpenAI Whisper
- [x] TTS via ElevenLabs (streaming)
- [x] RAG pipeline with ChromaDB
- [x] WebSocket token streaming
- [x] Configurable agent registry
- [x] Production deployment
- [ ] Long-term memory persistence (MongoDB)
- [ ] Multi-agent orchestration
- [ ] File upload & analysis (PDF, Excel)
- [ ] Role-based access control (RBAC)
- [ ] Usage analytics dashboard

---

## Contributing

Contributions, issues and feature requests are welcome. Feel free to check the [issues page](https://github.com/AroonKumarr/CyberX-AI_Agent_Platform/issues).

1. Fork the project
2. Create your feature branch (`git checkout -b feat/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: add amazing feature'`)
4. Push to the branch (`git push origin feat/amazing-feature`)
5. Open a Pull Request

---

## License

Distributed under the [MIT](LICENSE) License.

---

<div align="center">
  Built by <a href="https://github.com/AroonKumarr">Aroon Kumar</a> &nbsp;·&nbsp; Live at <a href="https://aigilityx.com">aigilityx.com</a> &nbsp;·&nbsp; <a href="https://linkedin.com/in/aroon-kumar0">LinkedIn</a>
</div>
