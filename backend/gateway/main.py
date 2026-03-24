"""
ConverseX API Gateway
=====================

A unified API Gateway that routes requests to microservices:
- STT (Speech-to-Text): http://localhost:8001
- TTS (Text-to-Speech): http://localhost:8002
- RAG (Document Q&A): http://localhost:8003

Installation:
    pip install fastapi uvicorn requests python-multipart

Run for gateway:
    uvicorn main:app --host 0.0.0.0 --port 8000

API Documentation:
    http://localhost:8000/docs
"""

import os
import logging
from typing import Optional
from io import BytesIO
import sys

# Load env from .env when available (safe in non-venv envs too)
try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass


# Add the project root to Python path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import requests
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI
from agent_module.main import conversation_manager
from fastapi import WebSocket, WebSocketDisconnect
from agent_module.agents.ciso_agent import CISOAgent
from agent_module.agents.agent_factory import create_agent_from_user
from agent_module.storage.persistence import persist_agent


# ============================================================================
# CONFIGURATION
# ============================================================================

# Service URLs
STT_SERVICE_URL = os.getenv('STT_SERVICE_URL', 'http://localhost:8001')
TTS_SERVICE_URL = os.getenv('TTS_SERVICE_URL', 'http://localhost:8002')
RAG_SERVICE_URL = os.getenv('RAG_SERVICE_URL', 'http://localhost:8003')
AGENT_SERVICE_URL = os.getenv('AGENT_SERVICE_URL', 'http://localhost:8004')


# Timeouts (in seconds)
STT_TIMEOUT = int(os.getenv('STT_TIMEOUT', '60'))
TTS_TIMEOUT = int(os.getenv('TTS_TIMEOUT', '60'))
RAG_TIMEOUT = int(os.getenv('RAG_TIMEOUT', '120'))
AGENT_TIMEOUT = int(os.getenv('AGENT_TIMEOUT', '120'))
SPEECH_TO_SPEECH_TIMEOUT = int(os.getenv('SPEECH_TO_SPEECH_TIMEOUT', '180'))





# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============================================================================
# FASTAPI APP
# ============================================================================

app = FastAPI(
    title="ConverseX API Gateway",
    description="Unified gateway for STT, TTS, and RAG services",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)


# ============================================================================
# PYDANTIC MODELS
# ============================================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # for dev only
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.options("/{path:path}")
async def options_handler(path: str):
    return JSONResponse(status_code=200)

ciso_agent = CISOAgent()


#Tempory endpoint(change 1: )
class ChatRequest(BaseModel):
    message: str
    document_id: Optional[str] = None
def _build_agents_dict(data: dict):
    """
    Build agents dict ONLY from selected_users (dynamic).
    - selected_users: list of {id, full_name, system_role, persona} -> create agents from role+persona
    No more hardcoded Aisha/Omar/Sara.
    """
    selected_users = data.get("selected_users") or []

    if selected_users:
        agents = {}
        for u in selected_users:
            user_id = u.get("id")
            if not user_id:
                continue
            agent = create_agent_from_user(
                user_id=str(user_id),
                full_name=u.get("full_name"),
                system_role=u.get("system_role"),
                persona=u.get("persona"),
            )
            agents[user_id] = agent
            try:
                persist_agent(agent)
            except Exception:
                pass
        return agents, [{"agent_id": u["id"]} for u in selected_users if u.get("id")]
    return {}, []


@app.websocket("/ws/multi-agent")
async def multi_agent_ws(ws: WebSocket):
    await ws.accept()

    try:
        while True:
            data = await ws.receive_json()

            conversation_id = data.get("conversation_id")
            message = data.get("message")

            if not message:
                await ws.send_json({"type": "error", "message": "Missing message"})
                continue

            if not conversation_id:
                await ws.send_json({"type": "error", "message": "conversation_id is required"})
                continue

            agents_dict, agent_list = _build_agents_dict(data)
            if not agents_dict:
                await ws.send_json({
                    "type": "error",
                    "message": "No valid agents selected. Please select users under an advisor and try again."
                })
                continue

            conversation = conversation_manager.get_conversation(conversation_id)
            if not conversation:
                conversation_id = conversation_manager.create_conversation(
                    agents=agent_list,
                    topic="Multi-agent discussion"
                )
                await ws.send_json({
                    "type": "conversation_created",
                    "conversation_id": conversation_id
                })

            async for event in conversation_manager.stream_agent_conversation(
                conversation_id=conversation_id,
                agents_dict=agents_dict,
                user_message=message
            ):
                await ws.send_json(event)

    except WebSocketDisconnect:
        pass

    finally:
        print("WebSocket connection closed")


def query_rag(document_id: str, question: str) -> str:
    """
    Query the RAG microservice for a given document and question.
    Returns the answer as a string.
    """
    try:
        response = requests.post(
            f"{RAG_SERVICE_URL}/query/",
            data={
                "document_id": document_id,
                "question": question
            },
            timeout=RAG_TIMEOUT
        )
        response.raise_for_status()
        return response.json().get("answer", "")
    except Exception as e:
        logger.error(f"RAG query failed: {e}")
        return ""  
@app.websocket("/ws/ciso-chat")
async def ciso_chat_ws(ws: WebSocket):
    await ws.accept()
    try:
        while True:
            data = await ws.receive_json()
            message = data.get("message")
            document_id = data.get("document_id")

            if not message:
                await ws.send_json({"type": "error", "message": "Missing message"})
                continue

            # RAG query (blocking for now; optionally make async)
            rag_answer = None
            if document_id:
                rag_answer = query_rag(document_id, message)

            # Generate AI response (synchronous)
            response = ciso_agent.generate(
                user_message=message,
                rag_context=rag_answer
            )

            # Send response to frontend
            await ws.send_json({
                "type": "agent_message",
                "content": response
            })

            await ws.send_json({"type": "conversation_complete"})

    except WebSocketDisconnect:
        print("CISO WebSocket disconnected")



@app.post("/chat")
async def chat_router(req: ChatRequest):
    """
    CISO Chat Entry Point - Uses local CISOAgent for AI responses.
    Optionally queries RAG service if document_id is provided.
    """
    try:
        logger.info("Chat request received")
        logger.info(f"Message: {req.message}")
        logger.info(f"Document ID: {req.document_id}")

        rag_answer = None

        # ===============================
        # Step 1: RAG (optional - only if document_id provided)
        # ===============================
        if req.document_id:
            try:
                logger.info("Routing to RAG service")
                response = requests.post(
                    f"{RAG_SERVICE_URL}/query/",
                    data={
                        "question": req.message
                    },
                    timeout=RAG_TIMEOUT
                )
                response.raise_for_status()
                rag_answer = response.json().get("answer", "")
                logger.info(f"RAG Answer: {rag_answer[:100] if rag_answer else 'None'}...")
            except Exception as rag_error:
                logger.warning(f"RAG query failed (continuing without context): {rag_error}")

        # ===============================
        # Step 2: Use local CISOAgent for AI response
        # ===============================
        logger.info("Generating response with CISOAgent")
        answer = ciso_agent.generate(
            user_message=req.message,
            rag_context=rag_answer
        )

        logger.info(f"CISO Agent response: {answer[:100] if answer else 'None'}...")

        return {
            "answer": answer or "I apologize, I couldn't generate a response. Please try again."
        }

    except Exception as e:
        logger.error(f"Chat routing error: {e}")
        return create_error_response("CHAT", e)


@app.post("/chat/stream")
async def chat_stream(req: ChatRequest):
    """
    Streaming CISO Chat - Returns Server-Sent Events with streaming response.
    """
    import json
    
    async def generate_stream():
        try:
            logger.info("Streaming chat request received")
            logger.info(f"Message: {req.message}")

            rag_answer = None

            # RAG query if document_id provided
            if req.document_id:
                try:
                    response = requests.post(
                        f"{RAG_SERVICE_URL}/query/",
                        data={"question": req.message},
                        timeout=RAG_TIMEOUT
                    )
                    response.raise_for_status()
                    rag_answer = response.json().get("answer", "")
                except Exception as rag_error:
                    logger.warning(f"RAG query failed: {rag_error}")

            # Stream the response
            for chunk in ciso_agent.generate_stream(
                user_message=req.message,
                rag_context=rag_answer
            ):
                yield f"data: {json.dumps({'content': chunk})}\n\n"

            # Send completion signal
            yield f"data: {json.dumps({'done': True})}\n\n"

        except Exception as e:
            logger.error(f"Streaming error: {e}")
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(
        generate_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )


# till here 1

class TTSRequest(BaseModel):
    """Request model for Text-to-Speech"""
    text: str
    voice: Optional[str] = "coral"

class ServiceHealthResponse(BaseModel):
    """Response model for health checks"""
    service: str
    status: str
    url: str

# ============================================================================
# UTILITY FUNCTIONS
# ============================================================================

def create_error_response(service: str, error: Exception) -> JSONResponse:
    """
    Create a standardized error response.
    
    Args:
        service: Name of the service that failed
        error: The exception that occurred
        
    Returns:
        JSONResponse with error details
    """
    error_message = str(error)
    logger.error(f"{service} service error: {error_message}")
    
    if isinstance(error, requests.exceptions.ConnectionError):
        return JSONResponse(
            status_code=503,
            content={
                "error": f"{service} service unavailable",
                "detail": f"Could not connect to {service} service. Is it running?",
                "service": service
            }
        )
    elif isinstance(error, requests.exceptions.Timeout):
        return JSONResponse(
            status_code=504,
            content={
                "error": f"{service} service timeout",
                "detail": f"{service} service took too long to respond",
                "service": service
            }
        )
    elif isinstance(error, requests.exceptions.HTTPError):
        return JSONResponse(
            status_code=error.response.status_code,
            content={
                "error": f"{service} service error",
                "detail": error_message,
                "service": service
            }
        )
    else:
        return JSONResponse(
            status_code=500,
            content={
                "error": f"{service} service error",
                "detail": error_message,
                "service": service
            }
        )

def check_service_health(service_name: str, url: str) -> dict:
    """
    Check if a service is healthy.
    
    Args:
        service_name: Name of the service
        url: Base URL of the service
        
    Returns:
        dict with service health status
    """
    try:
        response = requests.get(f"{url}/health", timeout=5)
        return {
            "service": service_name,
            "status": "healthy" if response.status_code == 200 else "unhealthy",
            "url": url
        }
    except Exception as e:
        return {
            "service": service_name,
            "status": "unavailable",
            "url": url,
            "error": str(e)
        }

# ============================================================================
# GATEWAY ENDPOINTS
# ============================================================================

@app.get("/")
async def root():
    """Root endpoint with gateway information"""
    return {
        "service": "ConverseX API Gateway",
        "version": "1.0.0",
        "endpoints": {
            "stt": "POST /stt - Speech to Text",
            "tts": "POST /tts - Text to Speech",
            "rag": "POST /rag - Document Q&A",
            "speech_to_speech": "POST /speech-to-speech - Full speech pipeline"
        },
        "documentation": "/docs"
    }

@app.get("/health")
async def health_check():
    """
    Health check endpoint that verifies all downstream services.
    
    Returns:
        JSON with health status of gateway and all services
    """
    logger.info("Health check requested")
    
    services_health = {
        "gateway": "healthy",
        "services": {
            "stt": check_service_health("STT", STT_SERVICE_URL),
            "tts": check_service_health("TTS", TTS_SERVICE_URL),
            "rag": check_service_health("RAG", RAG_SERVICE_URL),
            "agent": check_service_health("AGENT", AGENT_SERVICE_URL)

        }
    }
    
    return services_health

# ============================================================================
# STT ENDPOINT
# ============================================================================

@app.post("/stt")
async def speech_to_text(audio: UploadFile = File(...)):
    """
    Speech-to-Text endpoint.
    
    Accepts an audio file and returns the transcription.
    
    Args:
        audio: Audio file (WAV, MP3, etc.)
        
    Returns:
        JSON with transcription
    """
    try:
        logger.info(f"STT request received - File: {audio.filename}")
        
        # Read audio file
        audio_data = await audio.read()
        
        # Prepare multipart form data for STT service
        files = {
            'file': (audio.filename, audio_data, audio.content_type or 'audio/mpeg')
        }
        
        # Forward to STT service at /stt/ endpoint
        logger.info(f"Forwarding to STT service: {STT_SERVICE_URL}/stt/")
        response = requests.post(
            f"{STT_SERVICE_URL}/stt/",
            files=files,
            timeout=STT_TIMEOUT
        )
        response.raise_for_status()
        
        result = response.json()
        logger.info(f"✓ STT completed successfully")
        logger.info(f"Transcription: {str(result.get('transcription', ''))[:100]}...")
        
        return result
    
    except Exception as e:
        logger.error(f"STT endpoint error: {e}")
        return create_error_response("STT", e)

# ============================================================================
# TTS ENDPOINT
# ============================================================================

@app.post("/tts")
async def text_to_speech(request: TTSRequest):
    """
    Text-to-Speech endpoint.
    
    Accepts text and voice parameters, returns generated audio.
    
    Args:
        request: TTSRequest with text and voice
        
    Returns:
        Audio file stream
    """
    try:
        logger.info(f"TTS request received - Text length: {len(request.text)}, Voice: {request.voice}")
        
        # Prepare request to TTS service
        data = {
            "text": request.text,
            "voice": request.voice,
            "output_format": "mp3"
        }
        
        # Forward to TTS service at /tts/ endpoint
        logger.info(f"Forwarding to TTS service: {TTS_SERVICE_URL}/tts/")
        response = requests.post(
            f"{TTS_SERVICE_URL}/tts/",
            json=data,
            timeout=TTS_TIMEOUT
        )
        response.raise_for_status()
        
        # TTS service returns JSON with audio_path, we need to download the file
        tts_result = response.json()
        audio_path = tts_result.get('audio_path', '')
        
        if not audio_path:
            raise Exception("TTS service did not return audio_path")
        
        # Extract filename from path
        filename = os.path.basename(audio_path)
        
        # Download the audio file from TTS service
        logger.info(f"Downloading audio file: {filename}")
        download_response = requests.get(
            f"{TTS_SERVICE_URL}/tts/download/{filename}",
            timeout=TTS_TIMEOUT,
            stream=True
        )
        download_response.raise_for_status()
        
        logger.info(f"✓ TTS completed successfully")
        
        # Stream audio response
        return StreamingResponse(
            BytesIO(download_response.content),
            media_type="audio/mpeg",
            headers={
                "Content-Disposition": f"attachment; filename={filename}"
            }
        )
    
    except Exception as e:
        logger.error(f"TTS endpoint error: {e}")
        return create_error_response("TTS", e)

# ============================================================================
# RAG ENDPOINT
# ============================================================================

@app.post("/rag/upload")
async def rag_upload(file: UploadFile = File(...)):
    """
    Upload a document to RAG service.
    Returns a document_id after successful upload.
    """
    try:
        logger.info(f"RAG upload request received - File: {file.filename}")

        file_data = await file.read()
        files = {
            "file": (file.filename, file_data, file.content_type or "application/pdf")
        }

        # Forward to RAG microservice upload endpoint
        response = requests.post(
            f"{RAG_SERVICE_URL}/rag/upload/",

            files=files,
            timeout=RAG_TIMEOUT
        )
        response.raise_for_status()

        result = response.json()
        document_id = result.get("document_id")

        logger.info(f"✓ RAG upload completed successfully, document_id: {document_id}")
        return { "message": "Upload successful"}

    except Exception as e:
        logger.error(f"RAG upload error: {e}")
        return create_error_response("RAG Upload", e)

    

@app.post("/rag/query")
async def rag_query(
    document_id: str = Form(...),
    question: str = Form(...)
):
    """
    Query a document already uploaded to RAG.
    """
    try:
        logger.info(f"RAG query request - Document ID: {document_id}, Question: {question[:100]}")

        data = {
            "document_id": document_id,
            "question": question
        }

        # Forward to RAG microservice query endpoint
        response = requests.post(
            f"{RAG_SERVICE_URL}/query/",
            data=data,
            timeout=RAG_TIMEOUT
        )
        response.raise_for_status()

        result = response.json()
        logger.info(f"✓ RAG query completed successfully, answer: {result.get('answer', '')[:100]}...")

        return result

    except Exception as e:
        logger.error(f"RAG query error: {e}")
        return create_error_response("RAG Query", e)

# ============================================================================
# MULTI-AGENT ENDPOINT
# ============================================================================

class AgentRequest(BaseModel):
    query: str
    context: Optional[dict] = None


@app.post("/agent")
async def agent_router(request: AgentRequest):
    try:
        logger.info("Multi-Agent request received")
        logger.info(f"Query: {request.query}")

        response = requests.post(
            f"{AGENT_SERVICE_URL}/run",
            json={
                "query": request.query,
                "context": request.context or {}
            },
            timeout=AGENT_TIMEOUT
        )

        response.raise_for_status()
        agent_result = response.json()

        logger.info("✓ Multi-Agent processing completed")

        return {
            "answer": agent_result.get("response", ""),
            "agent_id": agent_result.get("agent_id")
        }

    except Exception as e:
        logger.error(f"Agent endpoint error: {e}")
        return create_error_response("AGENT", e)

 

# ============================================================================
# SPEECH-TO-SPEECH PIPELINE
# ============================================================================


       

# ============================================================================
# SPEECH-TO-SPEECH PIPELINE
# ============================================================================

@app.post("/speech-to-speech")
async def speech_to_speech(
    audio: UploadFile = File(...),
    voice: Optional[str] = Form("coral")
):
    """
    Speech-to-Speech pipeline endpoint.
    
    Complete pipeline:
    1. Audio → STT → Text
    2. Text → LLM (optional processing)
    3. Response → TTS → Audio
    
    Args:
        audio: Input audio file
        voice: Voice for TTS output (default: "coral")
        
    Returns:
        Generated audio response
    """
    try:
        logger.info(f"Speech-to-Speech pipeline started - File: {audio.filename}")
        
        # ===================================================================
        # STEP 1: Speech-to-Text
        # ===================================================================
        logger.info("Step 1/3: Converting speech to text...")
        audio_data = await audio.read()
        
        files = {
            'file': (audio.filename, audio_data, audio.content_type or 'audio/mpeg')
        }
        
        stt_response = requests.post(
            f"{STT_SERVICE_URL}/stt/",
            files=files,
            timeout=STT_TIMEOUT
        )
        stt_response.raise_for_status()
        
        stt_result = stt_response.json()
        transcription = stt_result.get('transcription', '')
        
        # Handle if transcription is a dict (from your STT service)
        if isinstance(transcription, dict):
            transcription = transcription.get('text', '')
        
        logger.info(f"✓ Transcription: {transcription[:100]}...")
        
        if not transcription:
            raise ValueError("STT returned empty transcription")
        
        # ===================================================================
        # STEP 2: LLM Processing (Optional - Placeholder)
        # ===================================================================
        logger.info("Step 2/3: Processing with LLM (placeholder)...")
        
        # TODO: Integrate with your LLM service here
        # For now, we'll just echo back the transcription with a prefix
        llm_response = f"You said: {transcription}"
        
        logger.info(f"✓ LLM response: {llm_response[:100]}...")
        
        # ===================================================================
        # STEP 3: Text-to-Speech
        # ===================================================================
        logger.info("Step 3/3: Converting response to speech...")
        
        tts_data = {
            "text": llm_response,
            "voice": voice,
            "output_format": "mp3"
        }
        
        tts_response = requests.post(
            f"{TTS_SERVICE_URL}/tts/",
            json=tts_data,
            timeout=TTS_TIMEOUT
        )
        tts_response.raise_for_status()
        
        # Get audio file path from TTS response
        tts_result = tts_response.json()
        audio_path = tts_result.get('audio_path', '')
        filename = os.path.basename(audio_path)
        
        # Download the audio file
        download_response = requests.get(
            f"{TTS_SERVICE_URL}/tts/download/{filename}",
            timeout=TTS_TIMEOUT,
            stream=True
        )
        download_response.raise_for_status()
        
        logger.info(f"✓ Speech-to-Speech pipeline completed successfully")
        
        # Return audio response
        return StreamingResponse(
            BytesIO(download_response.content),
            media_type="audio/mpeg",
            headers={
                "Content-Disposition": f"attachment; filename=response.mp3",
                "X-Transcription": transcription,
                "X-LLM-Response": llm_response
            }
        )
    
    except Exception as e:
        logger.error(f"Speech-to-Speech pipeline error: {e}")
        return create_error_response("Speech-to-Speech Pipeline", e)

# ============================================================================
# ADVANCED PIPELINE: SPEECH + RAG
# ============================================================================

@app.post("/speech-to-rag")
async def speech_to_rag(
    audio: UploadFile = File(...),
    document: UploadFile = File(...),
    voice: Optional[str] = Form("coral")
):
    """
    Speech-to-RAG pipeline endpoint.
    
    Pipeline:
    1. Audio → STT → Question
    2. Question + Document → RAG → Answer
    3. Answer → TTS → Audio
    
    Args:
        audio: Audio file with spoken question
        document: Document to query
        voice: Voice for TTS output
        
    Returns:
        Audio response with answer
    """
    try:
        logger.info(f"Speech-to-RAG pipeline started")
        
        # Step 1: Speech-to-Text
        logger.info("Step 1/3: Converting speech to text...")
        audio_data = await audio.read()
        
        stt_response = requests.post(
            f"{STT_SERVICE_URL}/stt/",
            files={'file': (audio.filename, audio_data, audio.content_type or 'audio/mpeg')},
            timeout=STT_TIMEOUT
        )
        stt_response.raise_for_status()
        
        stt_result = stt_response.json()
        question = stt_result.get('transcription', '')
        
        # Handle if transcription is a dict
        if isinstance(question, dict):
            question = question.get('text', '')
        
        logger.info(f"✓ Question: {question}")
        
        if not question:
            raise ValueError("STT returned empty transcription")
        
        # Step 2: RAG Query
        logger.info("Step 2/3: Querying document...")
        doc_data = await document.read()
        
        rag_response = requests.post(
            f"{RAG_SERVICE_URL}/query/",
            files={'file': (document.filename, doc_data, document.content_type or 'application/pdf')},
            data={'question': question},
            timeout=RAG_TIMEOUT
        )
        rag_response.raise_for_status()
        
        answer = rag_response.json().get('answer', '')
        logger.info(f"✓ Answer: {answer[:100]}...")
        
        if not answer:
            raise ValueError("RAG returned empty answer")
        
        # Step 3: Text-to-Speech
        logger.info("Step 3/3: Converting answer to speech...")
        
        tts_response = requests.post(
            f"{TTS_SERVICE_URL}/tts/",
            json={"text": answer, "voice": voice, "output_format": "mp3"},
            timeout=TTS_TIMEOUT
        )
        tts_response.raise_for_status()
        
        # Get audio file
        tts_result = tts_response.json()
        audio_path = tts_result.get('audio_path', '')
        filename = os.path.basename(audio_path)
        
        download_response = requests.get(
            f"{TTS_SERVICE_URL}/tts/download/{filename}",
            timeout=TTS_TIMEOUT,
            stream=True
        )
        download_response.raise_for_status()
        
        logger.info(f"✓ Speech-to-RAG pipeline completed successfully")
        
        return StreamingResponse(
            BytesIO(download_response.content),
            media_type="audio/mpeg",
            headers={
                "Content-Disposition": "attachment; filename=rag_response.mp3",
                "X-Question": question,
                "X-Answer": answer[:200]  # Truncate for header
            }
        )
    
    except Exception as e:
        logger.error(f"Speech-to-RAG pipeline error: {e}")
        return create_error_response("Speech-to-RAG Pipeline", e)

# ============================================================================
# ERROR HANDLERS
# ============================================================================

@app.exception_handler(HTTPException)
async def http_exception_handler(request, exc):
    """Handle HTTP exceptions gracefully"""
    logger.error(f"HTTP exception: {exc.detail}")
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": "Request failed",
            "detail": exc.detail
        }
    )

@app.exception_handler(Exception)
async def general_exception_handler(request, exc):
    """Handle all other exceptions gracefully"""
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={
            "error": "Internal server error",
            "detail": "An unexpected error occurred. Please try again."
        }
    )

# ============================================================================
# STARTUP/SHUTDOWN EVENTS
# ============================================================================

@app.on_event("startup")
async def startup_event():
    """Log startup information"""
    logger.info("=" * 70)
    logger.info("ConverseX API Gateway Starting")
    logger.info("=" * 70)
    logger.info(f"STT Service: {STT_SERVICE_URL}")
    logger.info(f"TTS Service: {TTS_SERVICE_URL}")
    logger.info(f"RAG Service: {RAG_SERVICE_URL}")
    logger.info("=" * 70)
    logger.info("Gateway ready at http://0.0.0.0:8000")
    logger.info("API Documentation: http://0.0.0.0:8000/docs")
    logger.info("=" * 70)

@app.on_event("shutdown")
async def shutdown_event():
    """Log shutdown information"""
    logger.info("ConverseX API Gateway shutting down...")
