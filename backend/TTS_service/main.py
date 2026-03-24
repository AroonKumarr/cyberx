"""
TTS Module with Mistral 7B Local Model and OpenAI Fallback
===========================================================

This module provides text-to-speech functionality with a two-tier approach:
1. Primary: Local Mistral 7B TTS model
2. Fallback: OpenAI TTS API (gpt-4o-mini-tts)

Requirements:
    pip install transformers torch torchaudio openai fastapi uvicorn pydantic python-dotenv

Configuration:
    - Create a .env file with OPENAI_API_KEY and optionally OPENAI_PROJECT_ID
    - Ensure Mistral TTS model is available locally (configured below)
"""

import os
import logging
from pathlib import Path
from typing import Optional
import warnings

# Load environment variables from .env file
try:
    from dotenv import load_dotenv
    load_dotenv()  # Load .env file
    logger_temp = logging.getLogger(__name__)
    logger_temp.info("✓ Loaded environment variables from .env file")
except ImportError:
    print("Warning: python-dotenv not installed. Install with: pip install python-dotenv")
except Exception as e:
    print(f"Warning: Could not load .env file: {e}")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Suppress unnecessary warnings
warnings.filterwarnings('ignore')

# ============================================================================
# CONFIGURATION
# ============================================================================

# OpenAI Configuration (loaded from .env file)
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
OPENAI_PROJECT_ID = os.getenv("OPENAI_PROJECT_ID") 

# Local Mistral TTS model path (update this to your local model path)
# Example: "mistralai/Mistral-7B-TTS" or local path like "./models/mistral-7b-tts"
MISTRAL_MODEL_PATH = "mistralai/Mistral-7B-TTS"

# Output directory for generated audio files
OUTPUT_DIR = Path("./tts_output")
OUTPUT_DIR.mkdir(exist_ok=True)

# ============================================================================
# CORE TTS FUNCTIONALITY
# ============================================================================

def _generate_with_mistral(text: str, output_path: str) -> bool:
    """
    Attempt to generate speech using local Mistral 7B TTS model.
    
    Args:
        text: Input text to convert to speech
        output_path: Path where the audio file should be saved
        
    Returns:
        bool: True if successful, False otherwise
    """
    try:
        logger.info("Attempting to generate speech with Mistral 7B TTS...")
        
        # Import required libraries for Mistral TTS
        from transformers import AutoProcessor, AutoModel
        import torch
        import torchaudio
        
        # Load the Mistral TTS model and processor
        logger.info(f"Loading Mistral model from: {MISTRAL_MODEL_PATH}")
        processor = AutoProcessor.from_pretrained(MISTRAL_MODEL_PATH)
        model = AutoModel.from_pretrained(MISTRAL_MODEL_PATH)
        
        # Set device (GPU if available, otherwise CPU)
        device = "cuda" if torch.cuda.is_available() else "cpu"
        model = model.to(device)
        logger.info(f"Using device: {device}")
        
        # Process the input text
        inputs = processor(text=text, return_tensors="pt").to(device)
        
        # Generate audio
        with torch.no_grad():
            audio_output = model.generate(**inputs)
        
        # Save the audio file
        # Note: Adjust sample rate based on your model's output
        sample_rate = 16000  # Common sample rate for TTS models
        torchaudio.save(output_path, audio_output.cpu(), sample_rate)
        
        logger.info(f"✓ Mistral TTS succeeded. Audio saved to: {output_path}")
        return True
        
    except ImportError as e:
        logger.warning(f"✗ Mistral TTS dependencies not available: {e}")
        return False
    except FileNotFoundError as e:
        logger.warning(f"✗ Mistral model not found at {MISTRAL_MODEL_PATH}: {e}")
        return False
    except Exception as e:
        logger.warning(f"✗ Mistral TTS failed with error: {type(e).__name__}: {e}")
        return False


def _generate_with_openai(text: str, output_path: str, voice: str = "coral") -> bool:
    """
    Generate speech using OpenAI TTS API as fallback.
    
    Args:
        text: Input text to convert to speech
        output_path: Path where the audio file should be saved
        voice: Voice to use (alloy, echo, fable, onyx, nova, shimmer, coral)
        
    Returns:
        bool: True if successful, False otherwise
    """
    try:
        logger.info("🔄 Falling back to OpenAI TTS API...")
        
        if not OPENAI_API_KEY:
            logger.error("OPENAI_API_KEY not found in environment variables")
            raise ValueError("OPENAI_API_KEY environment variable not set. Please add it to your .env file")
        
        # Import OpenAI SDK
        try:
            from openai import OpenAI
        except ImportError:
            logger.error("OpenAI package not installed")
            raise ImportError("OpenAI package not installed. Install with: pip install openai")
        
        # Initialize OpenAI client with optional project ID
        client_kwargs = {"api_key": OPENAI_API_KEY}
        if OPENAI_PROJECT_ID:
            client_kwargs["project"] = OPENAI_PROJECT_ID
            logger.info(f"Using OpenAI Project ID: {OPENAI_PROJECT_ID}")
        
        client = OpenAI(**client_kwargs)
        
        # Generate speech using OpenAI TTS
        logger.info(f"Generating speech with OpenAI (voice: {voice})...")
        
        try:
            response = client.audio.speech.create(
                model="gpt-4o-mini-tts",
                voice=voice,
                input=text
            )
        except Exception as api_error:
            logger.error(f"OpenAI API request failed: {api_error}")
            raise
        
        # Save the audio file
        try:
            response.stream_to_file(output_path)
        except Exception as save_error:
            logger.error(f"Failed to save audio file: {save_error}")
            raise
        
        logger.info(f"✓ OpenAI TTS succeeded. Audio saved to: {output_path}")
        return True
        
    except ValueError as e:
        logger.error(f"✗ Configuration error: {e}")
        raise
    except ImportError as e:
        logger.error(f"✗ Import error: {e}")
        raise
    except Exception as e:
        logger.error(f"✗ OpenAI TTS failed: {type(e).__name__}: {e}")
        raise


def text_to_speech(text: str, voice: str = "coral", output_format: str = "mp3") -> str:
    """
    Convert text to speech using Mistral TTS with OpenAI fallback.
    
    This function first attempts to use a local Mistral 7B TTS model. If that fails
    for any reason (model not available, error, etc.), it automatically falls back
    to OpenAI's TTS API.
    
    Args:
        text: The text to convert to speech
        voice: Voice to use for OpenAI fallback (default: "coral")
               Options: alloy, echo, fable, onyx, nova, shimmer, coral
        output_format: Audio format (default: "mp3", can also use "wav")
        
    Returns:
        str: Path to the generated audio file
        
    Raises:
        Exception: If both Mistral and OpenAI TTS fail
        
    Example:
        >>> audio_path = text_to_speech("Hello, world!")
        >>> print(f"Audio saved to: {audio_path}")
    """
    if not text or not text.strip():
        raise ValueError("Text input cannot be empty")
    
    # Generate unique filename
    import hashlib
    text_hash = hashlib.md5(text.encode()).hexdigest()[:8]
    filename = f"tts_{text_hash}.{output_format}"
    output_path = str(OUTPUT_DIR / filename)
    
    logger.info(f"Processing text-to-speech request: '{text[:50]}...'")
    
    # Try Mistral TTS first (wrapped in try-catch to ensure it never crashes the app)
    mistral_success = False
    try:
        mistral_success = _generate_with_mistral(text, output_path)
    except Exception as mistral_error:
        logger.warning(f"Mistral TTS encountered an error: {mistral_error}")
        mistral_success = False
    
    if mistral_success:
        return output_path
    
    # Fallback to OpenAI TTS
    logger.warning("⚠️  Mistral TTS unavailable. Using OpenAI TTS as fallback.")
    print("⚠️  FALLBACK: Using OpenAI TTS due to Mistral model unavailability")
    
    try:
        _generate_with_openai(text, output_path, voice)
        return output_path
    except ValueError as config_error:
        # Configuration errors (missing API key, etc.)
        error_msg = f"OpenAI configuration error: {config_error}. Please check your .env file."
        logger.error(error_msg)
        raise Exception(error_msg)
    except ImportError as import_error:
        # Missing dependencies
        error_msg = f"Missing required package: {import_error}"
        logger.error(error_msg)
        raise Exception(error_msg)
    except Exception as openai_error:
        # Any other OpenAI-related errors
        error_msg = f"OpenAI TTS failed: {openai_error}"
        logger.error(error_msg)
        raise Exception(f"Both Mistral and OpenAI TTS failed. Last error: {openai_error}")


# ============================================================================
# FASTAPI WRAPPER (OPTIONAL)
# ============================================================================

try:
    from fastapi import FastAPI, HTTPException
    from pydantic import BaseModel, Field
    from fastapi.responses import FileResponse
    from fastapi.middleware.cors import CORSMiddleware
    
    app = FastAPI(
        title="TTS Service",
        description="Text-to-Speech service with Mistral and OpenAI fallback",
        version="1.0.0"
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    
    class TTSRequest(BaseModel):
        """Request model for TTS endpoint"""
        text: str = Field(..., description="Text to convert to speech", min_length=1)
        voice: str = Field(
            default="coral",
            description="Voice to use (for OpenAI fallback)",
            pattern="^(alloy|echo|fable|onyx|nova|shimmer|coral)$"
        )
        output_format: str = Field(
            default="mp3",
            description="Output audio format",
            pattern="^(mp3|wav)$"
        )
    
    class TTSResponse(BaseModel):
        """Response model for TTS endpoint"""
        audio_path: str
        message: str
    
    @app.post("/tts/", response_model=TTSResponse)
    async def generate_speech(request: TTSRequest):
        """
        Generate speech from text using Mistral TTS with OpenAI fallback.
        
        - **text**: The text to convert to speech (required)
        - **voice**: Voice selection for OpenAI fallback (default: coral)
        - **output_format**: Audio format - mp3 or wav (default: mp3)
        """
        try:
            audio_path = text_to_speech(
                text=request.text,
                voice=request.voice,
                output_format=request.output_format
            )
            return TTSResponse(
                audio_path=audio_path,
                message="Speech generated successfully"
            )
        except Exception as e:
            logger.error(f"TTS endpoint error: {e}")
            raise HTTPException(status_code=500, detail=str(e))
    
    @app.get("/tts/download/{filename}")
    async def download_audio(filename: str):
        """Download a generated audio file"""
        # Sanitize filename to prevent path traversal
        safe_filename = os.path.basename(filename)
        file_path = (OUTPUT_DIR / safe_filename).resolve()
        if not str(file_path).startswith(str(OUTPUT_DIR.resolve())):
            raise HTTPException(status_code=400, detail="Invalid filename")
        if not file_path.exists():
            raise HTTPException(status_code=404, detail="Audio file not found")
        return FileResponse(file_path)
    
    @app.get("/health")
    async def health_check():
        """Health check endpoint"""
        return {
            "status": "healthy",
            "mistral_available": Path(MISTRAL_MODEL_PATH).exists() if not MISTRAL_MODEL_PATH.startswith("mistralai/") else "unknown",
            "openai_configured": bool(OPENAI_API_KEY)
        }
    
    FASTAPI_AVAILABLE = True
    
except ImportError:
    FASTAPI_AVAILABLE = False
    logger.info("FastAPI not available. Install with: pip install fastapi uvicorn")


# ============================================================================
# MAIN EXECUTION (FOR TESTING)
# ============================================================================

