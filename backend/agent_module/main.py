from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware


# ✅ ALWAYS absolute imports
from agent_module.models.agent_schema import AgentCreate
from agent_module.agents.base_agent import CyberAgent
from agent_module.conversations.manager import ConversationManager
from agent_module.models.conversation import ConversationCreate

from pydantic import BaseModel
from typing import Optional
import json
import uuid
import os
from pathlib import Path
from dotenv import load_dotenv
from openai import OpenAI

# Load environment first
load_dotenv()

# Verify environment variables
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
OPENAI_PROJECT_ID = os.getenv("OPENAI_PROJECT_ID")



if not OPENAI_API_KEY:
    print("WARNING: OPENAI_API_KEY not found in environment")
    # Create a placeholder client that will fail gracefully
    client = None
else:
    # Initialize OpenAI client with API key AND Project ID
    client = OpenAI(
        api_key=OPENAI_API_KEY,
        project=OPENAI_PROJECT_ID
    )



app = FastAPI(title="CyberX Multi-Agent Backend", version="1.0")

# ============= ADD THIS SECTION =============
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows all origins
    allow_credentials=True,
    allow_methods=["*"],  # Allows all methods
    allow_headers=["*"],  # Allows all headers
)

# In-memory agent storage (loaded from JSON)
AGENTS = {}

# Conversation manager
conversation_manager = ConversationManager()

# Path to agents storage
BASE_DIR = Path(__file__).resolve().parent
STORAGE_PATH = BASE_DIR / "storage" / "agents.json"


# ============= PYDANTIC MODELS FOR REQUESTS =============

class MessageRequest(BaseModel):
    sender: str
    content: str


class StartConversationRequest(BaseModel):
    initial_message: str
    max_turns: int = 10


class EndConversationRequest(BaseModel):
    summary: Optional[str] = None


# ============= STARTUP: LOAD AGENTS FROM JSON =============

@app.on_event("startup")
async def load_agents():
    """Load all agents from storage/agents.json into memory"""
    if not STORAGE_PATH.exists():
        print("[Startup] agents.json not found, creating empty storage")
        STORAGE_PATH.parent.mkdir(exist_ok=True)
        with open(STORAGE_PATH, "w") as f:
            json.dump({}, f)
        return

    with open(STORAGE_PATH, "r") as f:
        agents_data = json.load(f)

    for agent_id, agent_info in agents_data.items():
        try:
            cyber_agent = CyberAgent(
                agent_id=agent_id,
                name=agent_info["name"],
                role=agent_info["role"],
                system_prompt=agent_info["system_prompt"],
                tools=agent_info.get("tools", [])
            )
            AGENTS[agent_id] = cyber_agent
            print(f"[Startup] Loaded agent: {agent_info['name']} ({agent_id})")
        except Exception as e:
            print(f"[Startup] Failed to load agent {agent_id}: {e}")

    print(f"[Startup] Total agents loaded: {len(AGENTS)}")


# ============= HELPER FUNCTIONS =============

async def generate_conversation_summary(messages):
    """
    Takes a list of conversation messages and returns an AI-generated summary.
    """
    if not client:
        return "Summary unavailable: OpenAI API key not configured."

    # Convert messages into readable chat history
    chat_history = "\n".join([
        f"{m['sender']}: {m['content']}"
        for m in messages
    ])

    prompt = f"""Summarize the following conversation in clear, simple language.

Conversation:
{chat_history}

Summary:"""

    try:
        completion = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": "You summarize conversations briefly and clearly."},
                {"role": "user", "content": prompt}
            ],
            max_tokens=200,
            temperature=0.7
        )

        summary_text = completion.choices[0].message.content
        return summary_text

    except Exception as e:
        print(f"[Summary Error] {e}")
        return f"Summary unavailable due to an AI error: {str(e)}"


# ============= AGENT ENDPOINTS =============

@app.post("/agents")
def create_agent(agent: AgentCreate):
    """Create a new agent and persist to storage"""
    agent_id = str(uuid.uuid4())

    # Create CyberAgent instance
    cyber_agent = CyberAgent(
        agent_id=agent_id,
        name=agent.name,
        role=agent.role,
        system_prompt=agent.system_prompt,
        tools=agent.tools
    )

    # Store in memory
    AGENTS[agent_id] = cyber_agent

    # Persist to JSON
    with open(STORAGE_PATH, "r+") as f:
        data = json.load(f)
        data[agent_id] = agent.dict()
        f.seek(0)
        json.dump(data, f, indent=2)
        f.truncate()

    print(f"[API] Created agent: {agent.name} ({agent_id})")

    return {
        "agent_id": agent_id,
        "name": agent.name,
        "status": "created"
    }


@app.get("/agents")
def list_agents():
    """List all loaded agents"""
    return {
        "agents": [
            {
                "agent_id": aid,
                "name": agent.name,
                "role": agent.role
            }
            for aid, agent in AGENTS.items()
        ],
        "count": len(AGENTS)
    }


@app.get("/agents/{agent_id}")
def get_agent(agent_id: str):
    """Get specific agent details"""
    if agent_id not in AGENTS:
        raise HTTPException(status_code=404, detail="Agent not found")
    
    agent = AGENTS[agent_id]
    return agent.get_info()


# ============= CONVERSATION ENDPOINTS =============

@app.post("/conversations")
def create_conversation(payload: ConversationCreate):
    """
    Create a new conversation between agents.
    Does NOT start the conversation yet - use /conversations/{id}/start for that.
    """
    # Validate agents exist
    for agent_id in payload.agent_ids:
        if agent_id not in AGENTS:
            raise HTTPException(
                status_code=404, 
                detail=f"Agent {agent_id} not found"
            )

    if len(payload.agent_ids) < 2:
        raise HTTPException(
            status_code=400,
            detail="Need at least 2 agents for a conversation"
        )

    # Prepare agent list for conversation
    agents = [{"agent_id": aid} for aid in payload.agent_ids]

    # Create conversation
    conversation_id = conversation_manager.create_conversation(
        agents=agents,
        topic=payload.topic
    )

    return {
        "conversation_id": conversation_id,
        "status": "created",
        "message": "Use POST /conversations/{id}/start to begin agent conversation"
    }


@app.get("/conversations/{conversation_id}")
def get_conversation(conversation_id: str):
    """Retrieve full conversation state and history"""
    conversation = conversation_manager.get_conversation(conversation_id)
    
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    return conversation

@app.post("/conversations/{conversation_id}/start")
def start_agent_conversation(
    conversation_id: str,
    request: StartConversationRequest,
    background_tasks: BackgroundTasks
):
    conversation = conversation_manager.get_conversation(conversation_id)
    
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    if conversation["status"] != "active":
        raise HTTPException(
            status_code=400,
            detail=f"Conversation is {conversation['status']}, cannot start"
        )

    background_tasks.add_task(
        conversation_manager.run_agent_conversation,
        conversation_id=conversation_id,
        agents_dict=AGENTS,  # ✅ FIXED
        initial_message=request.initial_message,
        max_turns=request.max_turns
    )

    return {
        "conversation_id": conversation_id,
        "status": "started",
        "message": "Conversation started in background"
    }


@app.post("/conversations/{conversation_id}/message")
def add_message_to_conversation(
    conversation_id: str,
    message: MessageRequest
):
    """
    Manually add a single message to the conversation.
    This does NOT trigger agent responses automatically.
    """
    conversation = conversation_manager.get_conversation(conversation_id)
    
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")

    conversation_manager.add_message(
        conversation_id=conversation_id,
        sender=message.sender,
        content=message.content
    )

    return {
        "status": "message added",
        "sender": message.sender
    }


@app.post("/conversations/{conversation_id}/end")
async def end_conversation(
    conversation_id: str,
    request: EndConversationRequest
):
    """
    End a conversation and save summary.
    If no summary provided, generates one using AI.
    """
    conversation = conversation_manager.get_conversation(conversation_id)

    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")

    # If user supplied summary → use it
    if request.summary:
        summary = request.summary
    else:
        # Otherwise call AI auto-summary
        messages = conversation.get("messages", [])
        if messages:
            summary = await generate_conversation_summary(messages)
        else:
            summary = f"Empty conversation on topic: {conversation.get('topic', 'N/A')}"

    conversation_manager.end_conversation(
        conversation_id=conversation_id,
        summary=summary
    )

    return {
        "conversation_id": conversation_id,
        "status": "closed",
        "summary": summary
    }


# ============= HEALTH CHECK =============

# @app.get("/")
# async def read_root():
#     # This serves your index.html file when you open http://localhost:8000
#     return FileResponse("index.html")




class AgentRunRequest(BaseModel):
    query: str
    context: Optional[dict] = None

@app.post("/run")
async def run_agent(request: AgentRunRequest):
    """
    This is the endpoint the Gateway calls.
    It forwards the query to your agents / conversation system.
    """
    # For example, pick first agent and create a conversation
    agent_ids = list(AGENTS.keys())
    if not agent_ids:
        return {"error": "No agents available"}
    
    agent_id = agent_ids[0]
    agent = AGENTS[agent_id]
    
    # Here you can use your agent logic
    # For now, just echo back the query
    response_text = f"[Agent {agent.name} says]: {request.query}"
    
    return {
        "agent_id": agent_id,
        "response": response_text
    }


@app.get("/health")
def health_check():
    # We moved your old status check here
    return {
        "service": "CyberX Multi-Agent Backend",
        "status": "running",
        "agents_loaded": len(AGENTS),
        "openai_configured": client is not None
    }