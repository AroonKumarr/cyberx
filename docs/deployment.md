# Deployment Guide

This guide covers deploying CyberX to production using three strategies: Docker Compose (single server), Railway/Render (backend), and Vercel (frontend).

---

## Prerequisites

- Docker & Docker Compose installed (for self-hosted)
- API keys for OpenAI, Anthropic, and ElevenLabs (optional)
- A MongoDB Atlas cluster (or self-hosted MongoDB)

---

## Option 1 — Docker Compose (Single Server)

Best for VPS deployments (DigitalOcean, Hetzner, AWS EC2, etc.).

### 1. Clone the repository

```bash
git clone https://github.com/AroonKumarr/CyberX-AI_Agent_Platform.git
cd CyberX-AI_Agent_Platform
```

### 2. Configure environment variables

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your actual values:

```env
# LLM Providers
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...

# Voice (optional — disables TTS/STT if blank)
ELEVENLABS_API_KEY=...

# Database
MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/cyberx

# App
APP_ENV=production
SECRET_KEY=your-secret-key-here
CORS_ORIGINS=https://yourdomain.com
```

### 3. Build and run

```bash
docker compose up --build -d
```

The app will be available at:
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- API Docs: `http://localhost:8000/docs`

### 4. Set up a reverse proxy (Nginx)

Point your domain to the server and use Nginx to proxy:

```nginx
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass http://localhost:3000;
    }

    location /api/ {
        proxy_pass http://localhost:8000;
    }

    location /ws/ {
        proxy_pass http://localhost:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

Then obtain an SSL certificate via Let's Encrypt:

```bash
certbot --nginx -d yourdomain.com
```

---

## Option 2 — Railway / Render (Backend)

### Railway

1. Create a new project at [railway.app](https://railway.app)
2. Connect your GitHub repository
3. Set the root directory to `backend/`
4. Add all environment variables from `.env.example` in the Railway dashboard
5. Railway auto-detects the `Dockerfile` and deploys

### Render

1. Create a new **Web Service** at [render.com](https://render.com)
2. Connect your GitHub repository
3. Set:
   - **Root Directory:** `backend`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
4. Add environment variables under **Environment**
5. Deploy

> **Note:** For WebSocket support on Render, ensure you're on a paid plan (free tier drops long-lived connections).

---

## Option 3 — Vercel (Frontend)

1. Import your repository at [vercel.com](https://vercel.com)
2. Set:
   - **Framework Preset:** Vite
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add environment variables:
   ```
   VITE_API_URL=https://your-backend-url.com
   VITE_WS_URL=wss://your-backend-url.com
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
   ```
4. Deploy

---

## Environment Variables Reference

### Backend (`backend/.env`)

| Variable | Required | Description |
|---|---|---|
| `OPENAI_API_KEY` | ✅ | OpenAI GPT-4o + Whisper + Embeddings |
| `ANTHROPIC_API_KEY` | ✅ | Anthropic Claude 3.5 Sonnet |
| `ELEVENLABS_API_KEY` | ⚪ | ElevenLabs TTS (voice disabled if blank) |
| `MONGODB_URI` | ✅ | MongoDB connection string |
| `APP_ENV` | ✅ | `development` or `production` |
| `SECRET_KEY` | ✅ | JWT signing secret |
| `CORS_ORIGINS` | ✅ | Comma-separated allowed origins |
| `CHROMA_PERSIST_DIR` | ⚪ | Path for ChromaDB persistence (default: `./chroma_db`) |

### Frontend (`frontend/.env`)

| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | ✅ | Backend REST API base URL |
| `VITE_WS_URL` | ✅ | Backend WebSocket base URL (`wss://...`) |
| `VITE_SUPABASE_URL` | ✅ | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | ✅ | Supabase anonymous key |

---

## Seeding the RAG Knowledge Base

After deployment, ingest documents into ChromaDB:

```bash
# From the project root
python scripts/seed_rag.py --dir ./docs --api-url https://your-backend-url.com
```

Or use the API directly:

```bash
curl -X POST https://your-backend-url.com/api/v1/rag/ingest \
  -F "file=@yourfile.pdf"
```

---

## Health Check

Verify your deployment is live:

```bash
curl https://your-backend-url.com/api/v1/health
# Expected: {"status": "ok", "version": "1.0.0"}
```

---

## Troubleshooting

**WebSocket connections dropping**
Ensure your reverse proxy has `proxy_read_timeout` set to at least `3600s` and WebSocket upgrade headers are forwarded correctly.

**ChromaDB data not persisting in Docker**
Mount a volume in `docker-compose.yml`:
```yaml
volumes:
  - ./chroma_data:/app/chroma_db
```

**CORS errors in production**
Set `CORS_ORIGINS` to your exact frontend domain, including the protocol (`https://yourdomain.com`).
