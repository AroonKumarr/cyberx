"""
STT Module with Local Whisper/Mistral and OpenAI Fallback
==========================================================

This module provides speech-to-text functionality with a two-tier approach:
1. Primary: Local Whisper or Mistral ASR model
2. Fallback: OpenAI Speech-to-Text API (gpt-4o-transcribe/gpt-4o-mini-transcribe)

Requirements:
    pip install transformers torch torchaudio openai fastapi uvicorn pydantic python-dotenv python-multipart

Configuration:
    - Create a .env file with OPENAI_API_KEY and optionally OPENAI_PROJECT_ID
    - Ensure Whisper/Mistral ASR model is available locally (configured below)
"""

import os
import logging
from pathlib import Path
from typing import Optional, Union, Dict, Any
import warnings
import json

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
OPENAI_PROJECT_ID = os.getenv("OPENAI_PROJECT_ID")  # Optional project ID

# Local Whisper model configuration
# Options: "openai/whisper-tiny", "openai/whisper-base", "openai/whisper-small", 
#          "openai/whisper-medium", "openai/whisper-large", "openai/whisper-large-v2"
# Or local path like: "./models/whisper-large"
WHISPER_MODEL_PATH = "openai/whisper-base"

# Alternative: Mistral ASR model path (if using Mistral for ASR)
MISTRAL_ASR_MODEL_PATH = "mistralai/Mistral-7B-ASR"  # Update if using Mistral

# Confidence threshold for local model (0.0 to 1.0)
# If confidence is below this, fallback to OpenAI
CONFIDENCE_THRESHOLD = 0.7

# Supported audio formats
SUPPORTED_FORMATS = ['.mp3', '.wav', '.m4a', '.flac', '.ogg', '.webm', '.mp4']

# ============================================================================
# CORE STT FUNCTIONALITY
# ============================================================================

def _transcribe_with_whisper(audio_file: str, language: Optional[str] = None) -> tuple[bool, str, float]:
    """
    Attempt to transcribe audio using local Whisper model.
    
    Args:
        audio_file: Path to the audio file
        language: Optional language code (e.g., 'en', 'es', 'fr')
        
    Returns:
        tuple: (success: bool, transcription: str, confidence: float)
    """
    try:
        logger.info("Attempting to transcribe with local Whisper model...")
        
        # Import required libraries
        from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor, pipeline
        import torch
        
        # Check if audio file exists
        if not os.path.exists(audio_file):
            logger.error(f"Audio file not found: {audio_file}")
            return False, "", 0.0
        
        # Set device (GPU if available, otherwise CPU)
        device = "cuda" if torch.cuda.is_available() else "cpu"
        torch_dtype = torch.float16 if torch.cuda.is_available() else torch.float32
        
        logger.info(f"Loading Whisper model from: {WHISPER_MODEL_PATH}")
        logger.info(f"Using device: {device}")
        
        # Load model and processor
        model = AutoModelForSpeechSeq2Seq.from_pretrained(
            WHISPER_MODEL_PATH,
            torch_dtype=torch_dtype,
            low_cpu_mem_usage=True,
            use_safetensors=True
        )
        model.to(device)
        
        processor = AutoProcessor.from_pretrained(WHISPER_MODEL_PATH)
        
        # Create ASR pipeline
        pipe = pipeline(
            "automatic-speech-recognition",
            model=model,
            tokenizer=processor.tokenizer,
            feature_extractor=processor.feature_extractor,
            max_new_tokens=128,
            chunk_length_s=30,
            batch_size=16,
            return_timestamps=False,
            torch_dtype=torch_dtype,
            device=device,
        )
        
        # Set language if provided
        generate_kwargs = {}
        if language:
            generate_kwargs["language"] = language
            logger.info(f"Using language: {language}")
        
        # Transcribe
        logger.info("Transcribing audio...")
        result = pipe(audio_file, generate_kwargs=generate_kwargs)
        
        transcription = result["text"].strip()
        
        # Calculate confidence (simple heuristic based on text length and coherence)
        # In production, you'd use actual model confidence scores if available
        confidence = min(1.0, len(transcription.split()) / 10.0)  # Simple heuristic
        
        if not transcription:
            logger.warning("Whisper returned empty transcription")
            return False, "", 0.0
        
        logger.info(f"✓ Whisper transcription succeeded (confidence: {confidence:.2f})")
        logger.info(f"Transcription: {transcription[:100]}...")
        
        return True, transcription, confidence
        
    except ImportError as e:
        logger.warning(f"✗ Whisper dependencies not available: {e}")
        return False, "", 0.0
    except FileNotFoundError as e:
        logger.warning(f"✗ Whisper model not found at {WHISPER_MODEL_PATH}: {e}")
        return False, "", 0.0
    except Exception as e:
        logger.warning(f"✗ Whisper transcription failed: {type(e).__name__}: {e}")
        return False, "", 0.0


def _transcribe_with_openai(
    audio_file: str,
    response_format: str = "text",
    prompt: str = "",
    language: str = "",
    diarize: bool = False
) -> Union[str, Dict[str, Any]]:
    """
    Transcribe audio using OpenAI Speech-to-Text API as fallback.
    
    Args:
        audio_file: Path to the audio file
        response_format: Format of the response (text, json, srt, vtt, verbose_json)
        prompt: Optional context to guide transcription
        language: Optional language code (ISO-639-1)
        diarize: Whether to use speaker diarization (returns JSON with segments)
        
    Returns:
        Union[str, Dict]: Transcription text or JSON with segments if diarize=True
        
    Raises:
        Exception: If OpenAI transcription fails
    """
    try:
        logger.info("🔄 Falling back to OpenAI Speech-to-Text API...")
        
        if not OPENAI_API_KEY:
            logger.error("OPENAI_API_KEY not found in environment variables")
            raise ValueError("OPENAI_API_KEY environment variable not set. Please add it to your .env file")
        
        # Check if file exists
        if not os.path.exists(audio_file):
            raise FileNotFoundError(f"Audio file not found: {audio_file}")
        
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
        
        # Select model based on diarization requirement
        model = "gpt-4o-transcribe-diarize" if diarize else "gpt-4o-mini-transcribe"
        logger.info(f"Using OpenAI model: {model}")
        
        # Open audio file
        try:
            with open(audio_file, "rb") as audio:
                # Prepare transcription parameters
                transcribe_kwargs = {
                    "model": model,
                    "file": audio,
                }
                
                # Add optional parameters
                if response_format:
                    transcribe_kwargs["response_format"] = response_format
                if prompt:
                    transcribe_kwargs["prompt"] = prompt
                    logger.info(f"Using prompt: {prompt[:50]}...")
                if language:
                    transcribe_kwargs["language"] = language
                    logger.info(f"Using language: {language}")
                
                # Transcribe
                logger.info("Transcribing with OpenAI...")
                transcript = client.audio.transcriptions.create(**transcribe_kwargs)
                
        except Exception as file_error:
            logger.error(f"Failed to read audio file: {file_error}")
            raise
        
        # Process response based on format
        if response_format == "verbose_json" or diarize:
            result = json.loads(transcript.model_dump_json())
            logger.info(f"✓ OpenAI transcription succeeded (with metadata)")
        else:
            result = transcript.text if hasattr(transcript, 'text') else str(transcript)
            logger.info(f"✓ OpenAI transcription succeeded")
            logger.info(f"Transcription: {str(result)[:100]}...")
        
        return result
        
    except ValueError as e:
        logger.error(f"✗ Configuration error: {e}")
        raise
    except ImportError as e:
        logger.error(f"✗ Import error: {e}")
        raise
    except FileNotFoundError as e:
        logger.error(f"✗ File error: {e}")
        raise
    except Exception as e:
        logger.error(f"✗ OpenAI transcription failed: {type(e).__name__}: {e}")
        raise


def speech_to_text(
    audio_file: str,
    response_format: str = "text",
    prompt: str = "",
    language: str = "",
    diarize: bool = False,
    force_openai: bool = False
) -> Union[str, Dict[str, Any]]:
    """
    Convert speech to text using Whisper with OpenAI fallback.
    
    This function first attempts to use a local Whisper model. If that fails
    for any reason (model not available, low confidence, error), it automatically
    falls back to OpenAI's Speech-to-Text API.
    
    Args:
        audio_file: Path to the audio file (mp3, wav, m4a, etc.)
        response_format: Response format - "text", "json", "srt", "vtt", "verbose_json"
                        (default: "text")
        prompt: Optional context to guide transcription
        language: Optional language code (ISO-639-1 format, e.g., "en", "es", "fr")
        diarize: Enable speaker diarization (uses gpt-4o-transcribe-diarize)
        force_openai: Skip local model and use OpenAI directly
        
    Returns:
        Union[str, Dict]: Transcription text or JSON with segments if diarize=True
        
    Raises:
        Exception: If both local and OpenAI transcription fail
        ValueError: If audio file format is not supported
        
    Example:
        >>> transcription = speech_to_text("audio.mp3")
        >>> print(transcription)
        
        >>> # With diarization
        >>> result = speech_to_text("meeting.mp3", diarize=True)
        >>> for segment in result['segments']:
        ...     print(f"Speaker {segment['speaker']}: {segment['text']}")
    """
    # Validate audio file
    if not audio_file or not os.path.exists(audio_file):
        raise FileNotFoundError(f"Audio file not found: {audio_file}")
    
    # Check file extension
    file_ext = Path(audio_file).suffix.lower()
    if file_ext not in SUPPORTED_FORMATS:
        raise ValueError(
            f"Unsupported audio format: {file_ext}. "
            f"Supported formats: {', '.join(SUPPORTED_FORMATS)}"
        )
    
    logger.info(f"Processing speech-to-text request for: {audio_file}")
    
    # Try local Whisper model first (unless forced to use OpenAI or diarization requested)
    whisper_success = False
    transcription = ""
    confidence = 0.0
    
    if not force_openai and not diarize:
        try:
            whisper_success, transcription, confidence = _transcribe_with_whisper(
                audio_file, 
                language if language else None
            )
            
            # Check if confidence meets threshold
            if whisper_success and confidence < CONFIDENCE_THRESHOLD:
                logger.warning(
                    f"Whisper confidence ({confidence:.2f}) below threshold "
                    f"({CONFIDENCE_THRESHOLD}). Falling back to OpenAI."
                )
                whisper_success = False
                
        except Exception as whisper_error:
            logger.warning(f"Whisper transcription encountered an error: {whisper_error}")
            whisper_success = False
    
    if whisper_success:
        # Return local transcription if successful
        if response_format == "json" or response_format == "verbose_json":
            return {
                "text": transcription,
                "language": language or "unknown",
                "confidence": confidence,
                "source": "whisper_local"
            }
        return transcription
    
    # Fallback to OpenAI
    logger.warning("⚠️  Local model unavailable or low confidence. Using OpenAI API as fallback.")
    print("⚠️  FALLBACK: Using OpenAI Speech-to-Text API")
    
    try:
        result = _transcribe_with_openai(
            audio_file=audio_file,
            response_format=response_format,
            prompt=prompt,
            language=language,
            diarize=diarize
        )
        return result
        
    except ValueError as config_error:
        error_msg = f"OpenAI configuration error: {config_error}. Please check your .env file."
        logger.error(error_msg)
        raise Exception(error_msg)
    except ImportError as import_error:
        error_msg = f"Missing required package: {import_error}"
        logger.error(error_msg)
        raise Exception(error_msg)
    except FileNotFoundError as file_error:
        error_msg = f"File error: {file_error}"
        logger.error(error_msg)
        raise Exception(error_msg)
    except Exception as openai_error:
        error_msg = f"OpenAI transcription failed: {openai_error}"
        logger.error(error_msg)
        raise Exception(f"Both Whisper and OpenAI transcription failed. Last error: {openai_error}")


# ============================================================================
# FASTAPI WRAPPER (OPTIONAL)
# ============================================================================

try:
    from fastapi import FastAPI, File, UploadFile, HTTPException, Form
    from pydantic import BaseModel, Field
    from typing import Optional as OptionalType
    import tempfile
    import shutil
    
    from fastapi.middleware.cors import CORSMiddleware

    app = FastAPI(
        title="STT Service",
        description="Speech-to-Text service with Whisper and OpenAI fallback",
        version="1.0.0"
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    
    class STTResponse(BaseModel):
        """Response model for STT endpoint"""
        transcription: Union[str, Dict[str, Any]]
        message: str
        source: str = Field(description="Source of transcription: 'whisper_local' or 'openai_api'")
    
    @app.post("/stt/", response_model=STTResponse)
    async def transcribe_audio(
        file: UploadFile = File(..., description="Audio file to transcribe"),
        response_format: str = Form(default="text", description="Response format: text, json, srt, vtt, verbose_json"),
        prompt: str = Form(default="", description="Optional context to guide transcription"),
        language: str = Form(default="", description="Optional language code (ISO-639-1)"),
        diarize: bool = Form(default=False, description="Enable speaker diarization"),
        force_openai: bool = Form(default=False, description="Force use of OpenAI API")
    ):
        """
        Transcribe audio to text using Whisper with OpenAI fallback.
        
        - **file**: Audio file (mp3, wav, m4a, flac, ogg, webm, mp4)
        - **response_format**: Output format (default: text)
        - **prompt**: Optional context for better accuracy
        - **language**: Optional language code (e.g., 'en', 'es', 'fr')
        - **diarize**: Enable speaker diarization (returns JSON with speaker segments)
        - **force_openai**: Skip local model and use OpenAI directly
        """
        temp_file = None
        try:
            # Validate file extension
            file_ext = Path(file.filename).suffix.lower()
            if file_ext not in SUPPORTED_FORMATS:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported audio format: {file_ext}. Supported: {', '.join(SUPPORTED_FORMATS)}"
                )
            
            # Save uploaded file to temporary location
            with tempfile.NamedTemporaryFile(delete=False, suffix=file_ext) as temp:
                temp_file = temp.name
                shutil.copyfileobj(file.file, temp)
            
            logger.info(f"Received file: {file.filename} (saved to {temp_file})")
            
            # Transcribe
            transcription = speech_to_text(
                audio_file=temp_file,
                response_format=response_format,
                prompt=prompt,
                language=language,
                diarize=diarize,
                force_openai=force_openai
            )
            
            # Determine source
            source = "openai_api" if force_openai else "whisper_local"
            if isinstance(transcription, dict) and "source" in transcription:
                source = transcription["source"]
            
            return STTResponse(
                transcription=transcription,
                message="Transcription completed successfully",
                source=source
            )
            
        except Exception as e:
            logger.error(f"STT endpoint error: {e}")
            raise HTTPException(status_code=500, detail=str(e))
        finally:
            # Clean up temporary file
            if temp_file and os.path.exists(temp_file):
                try:
                    os.unlink(temp_file)
                except:
                    pass

                
    
    @app.get("/health")
    async def health_check():
        """Health check endpoint"""
        whisper_available = "unknown"
        try:
            import transformers
            whisper_available = "installed"
        except ImportError:
            whisper_available = "not_installed"
        
        return {
            "status": "healthy",
            "whisper_available": whisper_available,
            "openai_configured": bool(OPENAI_API_KEY),
            "supported_formats": SUPPORTED_FORMATS
        }
    
    FASTAPI_AVAILABLE = True
    
except ImportError:
    FASTAPI_AVAILABLE = False
    logger.info("FastAPI not available. Install with: pip install fastapi uvicorn python-multipart")


