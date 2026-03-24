# CyberX - AI Agent Platform

A modern AI agent platform with voice capabilities, RAG integration, and real-time communication.

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Python 3.9+
- MongoDB (optional - runs in demo mode without it)

### Backend Setup (Python/FastAPI)

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements-full.txt

# Copy environment file
cp .env.example .env

# Edit .env with your API keys:
# - OPENAI_API_KEY
# - ANTHROPIC_API_KEY
# - ELEVENLABS_API_KEY
# - MONGODB_URI (optional)

# Run the backend
python config.py
```

### Frontend Setup (React/Vite)

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

## 📁 Project Structure

```
cyberx/
├── backend/                    # Python FastAPI backend
│   ├── agent_module/           # AI agent logic
│   ├── RAG/                    # RAG (Retrieval Augmented Generation)
│   ├── STT/                    # Speech-to-Text
│   ├── TTS_service/           # Text-to-Speech
│   ├── gateway/               # API Gateway
│   ├── config.py              # Main configuration
│   └── requirements-*.txt     # Dependency files
│
└── frontend/                   # React + Vite frontend
    ├── src/
    │   ├── components/        # UI components
    │   ├── lib/              # Utilities
    │   └── ...
    ├── supabase/             # Supabase configuration
    └── package.json
```

## 🛠️ Features

- **AI Agents** - Intelligent agents powered by OpenAI/Anthropic
- **Voice AI** - Speech-to-Text and Text-to-Speech integration
- **RAG** - Retrieval Augmented Generation for knowledge base
- **Real-time** - Live communication with WebSocket support
- **Modern UI** - Beautiful interface with shadcn-ui + Tailwind

## 🔧 Environment Variables

### Backend (.env)
```
OPENAI_API_KEY=your_openai_key
ANTHROPIC_API_KEY=your_anthropic_key
ELEVENLABS_API_KEY=your_elevenlabs_key
MONGODB_URI=your_mongodb_uri
```

### Frontend
The frontend connects to the backend API. Update the API URL in the frontend code if needed.

## 📝 License

MIT