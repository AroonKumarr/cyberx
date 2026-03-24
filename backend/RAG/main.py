"""
Production-Ready RAG Backend with Error Handling
=================================================

A robust Retrieval-Augmented Generation (RAG) system with:
- Document upload and processing (PDF, TXT, XLSX)
- Vector embeddings with Qdrant
- LLM integration (Mistral local + OpenAI fallback)
- Comprehensive error handling

Requirements:
    pip install fastapi uvicorn sentence-transformers qdrant-client pypdf beautifulsoup4 nltk pandas openpyxl requests scikit-learn python-dotenv

Configuration:
    Create a .env file with the following variables:
    - OPENAI_API_KEY
    - OPENAI_PROJECT_ID (optional)
    - QDRANT_URL
    - QDRANT_API_KEY
    - OLLAMA_API_URL (default: http://localhost:11434/api/chat)
"""

import os
import re
import uuid
import json
import logging
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple

import requests
import pandas as pd
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from sentence_transformers import SentenceTransformer
from qdrant_client import QdrantClient
from qdrant_client.models import VectorParams, Distance, PointStruct
from pypdf import PdfReader
from bs4 import BeautifulSoup
import nltk

# Load environment variables
try:
    from dotenv import load_dotenv
    load_dotenv()
    print("✓ Loaded environment variables from .env file")
except ImportError:
    print("Warning: python-dotenv not installed. Using system environment variables.")
except Exception as e:
    print(f"Warning: Could not load .env file: {e}")
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=env_path)

print(f"✓ Loaded environment variables from {env_path}")

# Download NLTK data
try:
    nltk.download('punkt', quiet=True)
except Exception as e:
    print(f"Warning: Could not download NLTK punkt tokenizer: {e}")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============================================================================
# CONFIGURATION - Set these in your .env file
# ============================================================================

# Directory configuration
UPLOAD_DIR = os.getenv('UPLOAD_DIR', os.path.join(os.getcwd(), 'uploads'))
CHUNKS_DIR = os.getenv('CHUNKS_DIR', os.path.join(os.getcwd(), 'chunks'))
FRONTEND_DIR = os.getenv('FRONTEND_DIR', os.path.join(os.path.dirname(os.path.dirname(__file__)), 'frontend'))

# Qdrant configuration
QDRANT_URL = os.getenv('QDRANT_URL')  # Set in .env: https://your-qdrant-instance.com
QDRANT_API_KEY = os.getenv('QDRANT_API_KEY')  # Set in .env: your-qdrant-api-key
COLLECTION = os.getenv('QDRANT_COLLECTION', 'rag-embeddings')

# OpenAI configuration
OPENAI_API_KEY = os.getenv('OPENAI_API_KEY')  # Set in .env: sk-proj-...
OPENAI_PROJECT_ID = os.getenv('OPENAI_PROJECT_ID')  # Optional
OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions'

# Ollama/Mistral configuration
OLLAMA_API_URL = os.getenv('OLLAMA_API_URL', 'http://localhost:11434/api/chat')
OLLAMA_MODEL = os.getenv('OLLAMA_MODEL', 'mistral:7b-instruct')

# Model configuration
EMBEDDING_MODEL = os.getenv('EMBEDDING_MODEL', 'all-MiniLM-L6-v2')
VECTOR_SIZE = int(os.getenv('VECTOR_SIZE', '384'))
BATCH_SIZE = int(os.getenv('BATCH_SIZE', '100'))

# RAG configuration
DEFAULT_TOP_K = int(os.getenv('DEFAULT_TOP_K', '5'))
DEFAULT_SCORE_THRESHOLD = float(os.getenv('DEFAULT_SCORE_THRESHOLD', '0.55'))
SIMILARITY_THRESHOLD = float(os.getenv('SIMILARITY_THRESHOLD', '0.90'))

# Create directories
try:
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    os.makedirs(CHUNKS_DIR, exist_ok=True)
    logger.info(f"✓ Directories created/verified: {UPLOAD_DIR}, {CHUNKS_DIR}")
except Exception as e:
    logger.error(f"Failed to create directories: {e}")

# ============================================================================
# GLOBAL INSTANCES
# ============================================================================

embedder = None
qdrant_client = None

def initialize_embedder():
    """Initialize the sentence transformer model."""
    global embedder
    try:
        if embedder is None:
            logger.info(f"Loading embedding model: {EMBEDDING_MODEL}")
            embedder = SentenceTransformer(EMBEDDING_MODEL)
            logger.info("✓ Embedding model loaded successfully")
        return embedder
    except Exception as e:
        logger.error(f"Failed to load embedding model: {e}")
        raise Exception(f"Embedding model initialization failed: {e}")


def initialize_qdrant():
    """Initialize Qdrant client and ensure collection exists."""
    global qdrant_client
    try:
        if not QDRANT_URL or not QDRANT_API_KEY:
            raise ValueError("QDRANT_URL and QDRANT_API_KEY must be set in .env file")
        
        if qdrant_client is None:
            logger.info(f"Connecting to Qdrant: {QDRANT_URL}")
            qdrant_client = QdrantClient(url=QDRANT_URL, api_key=QDRANT_API_KEY)
            logger.info("✓ Connected to Qdrant successfully")
        
        # Ensure collection exists
        try:
            if not qdrant_client.collection_exists(COLLECTION):
                logger.info(f"Creating collection: {COLLECTION}")
                qdrant_client.create_collection(
                    collection_name=COLLECTION,
                    vectors_config=VectorParams(size=VECTOR_SIZE, distance=Distance.COSINE)
                )
                logger.info(f"✓ Collection '{COLLECTION}' created successfully")
            else:
                logger.info(f"✓ Collection '{COLLECTION}' already exists")
        except Exception as e:
            logger.error(f"Failed to create/verify collection: {e}")
            raise
        
        return qdrant_client
    except Exception as e:
        logger.error(f"Qdrant initialization failed: {e}")
        raise Exception(f"Qdrant client initialization failed: {e}")


# ============================================================================
# DOCUMENT PROCESSING UTILITIES
# ============================================================================

def is_valid_chunk(chunk: str, min_words: int = 5, min_chars: int = 30) -> bool:
    """
    Validate if a text chunk is meaningful and not noise.
    
    Args:
        chunk: Text chunk to validate
        min_words: Minimum number of words required
        min_chars: Minimum number of characters required
        
    Returns:
        bool: True if chunk is valid, False otherwise
    """
    try:
        chunk = chunk.strip()
        
        # Check minimum length
        if len(chunk.split()) < min_words or len(chunk) < min_chars:
            return False
        
        # Check if contains alphabetic characters
        if not any(c.isalpha() for c in chunk):
            return False
        
        # Check if it's just separators
        if re.fullmatch(r"[-_=*#\s]+", chunk):
            return False
        
        # Check ratio of non-alphabetic words
        words = chunk.split()
        non_alpha_ratio = sum(1 for w in words if not any(c.isalpha() for c in w)) / len(words)
        if non_alpha_ratio > 0.8:
            return False
        
        return True
    except Exception as e:
        logger.warning(f"Error validating chunk: {e}")
        return False


def fetch_linkedin_article(link: str) -> str:
    """
    Fetch and extract text from a LinkedIn article or web page.
    
    Args:
        link: URL to fetch
        
    Returns:
        str: Extracted text content
    """
    try:
        logger.info(f"Fetching content from: {link}")
        resp = requests.get(link, timeout=10)
        resp.raise_for_status()
        
        soup = BeautifulSoup(resp.text, 'html.parser')
        text = soup.get_text(separator=' ', strip=True)
        logger.info(f"✓ Successfully fetched {len(text)} characters from {link}")
        return text
    except requests.exceptions.RequestException as e:
        logger.error(f"Failed to fetch {link}: {e}")
        return ""
    except Exception as e:
        logger.error(f"Error processing {link}: {e}")
        return ""


def clean_pdf(file_path: str) -> str:
    """
    Extract and clean text from PDF, filtering out title pages and appendices.
    
    Args:
        file_path: Path to PDF file
        
    Returns:
        str: Cleaned text content
    """
    try:
        reader = PdfReader(file_path)
        filtered_pages = []
        prev_short = None
        
        for i, page in enumerate(reader.pages):
            try:
                page_text = page.extract_text() or ''
                
                # Handle short pages (might be incomplete)
                if len(page_text.split()) < 10:
                    if prev_short is None:
                        prev_short = page_text
                    else:
                        prev_short += " " + page_text
                    continue
                
                # Skip appendix/index/references pages
                if any(kw in page_text.lower() for kw in ["appendix", "index", "references"]):
                    continue
                
                # Combine with previous short page if exists
                if prev_short:
                    page_text = prev_short + " " + page_text
                    prev_short = None
                
                filtered_pages.append(page_text)
            except Exception as e:
                logger.warning(f"Error processing page {i}: {e}")
                continue
        
        text = "\n".join(filtered_pages)
        logger.info(f"✓ Extracted {len(text)} characters from PDF")
        return text
    except Exception as e:
        logger.error(f"Failed to process PDF {file_path}: {e}")
        raise


def sentence_chunk(text: str, max_sentences: int = 5, overlap: int = 2) -> List[str]:
    """
    Split text into overlapping chunks based on sentences.
    
    Args:
        text: Text to chunk
        max_sentences: Maximum sentences per chunk
        overlap: Number of overlapping sentences
        
    Returns:
        List[str]: List of text chunks
    """
    try:
        sentences = nltk.sent_tokenize(text)
        chunks = []
        i = 0
        
        while i < len(sentences):
            chunk = " ".join(sentences[i:i+max_sentences]).strip()
            
            # Filter out numeric-only or very short chunks
            if len(chunk.split()) > 5 and not re.fullmatch(r"[\d\s\W]+", chunk):
                chunks.append(chunk)
            
            i += max_sentences - overlap
        
        logger.info(f"✓ Created {len(chunks)} sentence-based chunks")
        return chunks
    except Exception as e:
        logger.error(f"Error chunking text: {e}")
        return []


def deduplicate_embeddings(
    embeddings: List, 
    texts: List[str], 
    threshold: float = 0.90
) -> Tuple[List[str], List]:
    """
    Remove duplicate embeddings based on cosine similarity.
    
    Args:
        embeddings: List of embedding vectors
        texts: List of corresponding text chunks
        threshold: Similarity threshold for deduplication
        
    Returns:
        Tuple[List[str], List]: Deduplicated texts and embeddings
    """
    try:
        from sklearn.metrics.pairwise import cosine_similarity
        
        to_keep = [True] * len(texts)
        
        for i in range(len(embeddings)):
            if not to_keep[i]:
                continue
            
            # Compare with subsequent embeddings
            if i + 1 < len(embeddings):
                sims = cosine_similarity([embeddings[i]], embeddings[i+1:])[0]
                for j, sim in enumerate(sims, start=i+1):
                    if sim > threshold:
                        to_keep[j] = False
        
        deduped_texts = [t for keep, t in zip(to_keep, texts) if keep]
        deduped_embeddings = [e for keep, e in zip(to_keep, embeddings) if keep]
        
        logger.info(f"✓ Deduplicated: {len(texts)} -> {len(deduped_texts)} chunks")
        return deduped_texts, deduped_embeddings
    except Exception as e:
        logger.error(f"Deduplication failed: {e}")
        return texts, embeddings


# ============================================================================
# LLM INTERACTION
# ============================================================================

def ask_mistral(context: str, question: str, timeout: int = 10) -> str:
    """
    Query Mistral model via Ollama API.
    
    Args:
        context: Retrieved context for answering
        question: User's question
        timeout: Request timeout in seconds
        
    Returns:
        str: Answer from Mistral
    """
    try:
        logger.info("Querying Mistral model via Ollama...")
        
        prompt = (
            f"Context: {context}\n\n"
            f"Question: {question}\n"
            f"You are ConversX, the Chief AI Officer assistant. "
            f"Respond with ONLY one short, professional sentence. "
            f"Never use lists, never elaborate, never add extra detail. "
            f"If you do not comply, your answer will be rejected."
        )
        
        data = {
            "model": OLLAMA_MODEL,
            "messages": [{"role": "user", "content": prompt}]
        }
        
        headers = {"Content-Type": "application/json"}
        resp = requests.post(
            OLLAMA_API_URL, 
            json=data, 
            headers=headers, 
            timeout=timeout, 
            stream=True
        )
        resp.raise_for_status()
        
        # Stream response
        answer = ""
        for line in resp.iter_lines(decode_unicode=True):
            if not line:
                continue
            try:
                obj = json.loads(line)
                content = obj.get('message', {}).get('content', '')
                if content:
                    answer += content
            except json.JSONDecodeError as e:
                logger.warning(f"JSON parse error in streaming: {e}")
                continue
        
        answer = answer.strip()
        if answer:
            logger.info(f"✓ Mistral response: {answer[:100]}...")
        else:
            logger.warning("Mistral returned empty response")
        
        return answer
    except requests.exceptions.Timeout:
        logger.error("Mistral request timed out")
        return ""
    except requests.exceptions.RequestException as e:
        logger.error(f"Mistral API request failed: {e}")
        return ""
    except Exception as e:
        logger.error(f"Mistral error: {e}")
        return ""


def ask_openai(context: str, question: str, timeout: int = 60) -> str:
    """
    Query OpenAI API as fallback.
    
    Args:
        context: Retrieved context for answering
        question: User's question
        timeout: Request timeout in seconds
        
    Returns:
        str: Answer from OpenAI
    """
    try:
        logger.info("Querying OpenAI API...")
        
        if not OPENAI_API_KEY:
            raise ValueError("OPENAI_API_KEY not set in environment variables")
        
        headers = {
            'Authorization': f'Bearer {OPENAI_API_KEY}',
            'Content-Type': 'application/json'
        }
        
        # Add project ID if available
        if OPENAI_PROJECT_ID:
            headers['OpenAI-Project'] = OPENAI_PROJECT_ID
        
        data = {
            "model": "gpt-3.5-turbo",
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are ConversX, the Chief AI Officer assistant. "
                        "Always introduce yourself as ConversX, the CAIO assistant, "
                        "not as a generic AI or Mistral model. "
                        "Give a direct answer in 1-2 sentences. "
                        "Do NOT use lists or bullet points. "
                        "Only provide the most essential, actionable advice. "
                        "Be brief and to the point."
                    )
                },
                {
                    "role": "user",
                    "content": f"Context: {context}\n\nQuestion: {question}"
                }
            ]
        }
        
        resp = requests.post(OPENAI_API_URL, headers=headers, json=data, timeout=timeout)
        resp.raise_for_status()
        
        answer = resp.json()['choices'][0]['message']['content'].strip()
        logger.info(f"✓ OpenAI response: {answer[:100]}...")
        return answer
    except ValueError as e:
        logger.error(f"Configuration error: {e}")
        raise
    except requests.exceptions.RequestException as e:
        logger.error(f"OpenAI API request failed: {e}")
        return ""
    except Exception as e:
        logger.error(f"OpenAI error: {e}")
        return ""


# ============================================================================
# CORE RAG FUNCTIONS
# ============================================================================

def upload_document(file_path: str, filename: str) -> Dict[str, Any]:
    """
    Process and upload a document to the vector store.
    
    Args:
        file_path: Path to the file
        filename: Original filename
        
    Returns:
        Dict: Status and metadata about the upload
    """
    try:
        # Initialize services
        embedder = initialize_embedder()
        client = initialize_qdrant()
        
        ext = filename.lower().split('.')[-1]
        logger.info(f"Processing file: {filename} (type: {ext})")
        
        all_chunks = []
        
        # Process based on file type
        if ext == 'pdf':
            text = clean_pdf(file_path)
            for chunk in sentence_chunk(text, max_sentences=5, overlap=2):
                if is_valid_chunk(chunk):
                    all_chunks.append(chunk)
                else:
                    logger.debug(f"Rejected noisy chunk: {chunk[:50]}...")
        
        elif ext == 'txt':
            with open(file_path, 'r', encoding='utf-8') as f:
                text = f.read()
            for chunk in sentence_chunk(text, max_sentences=5, overlap=2):
                if is_valid_chunk(chunk):
                    all_chunks.append(chunk)
                else:
                    logger.debug(f"Rejected noisy chunk: {chunk[:50]}...")
        
        elif ext == 'xlsx':
            df = pd.read_excel(file_path, header=None)
            links = df.iloc[:, 0].dropna().tolist()
            for link in links:
                text = fetch_linkedin_article(str(link))
                if text:
                    for chunk in sentence_chunk(text, max_sentences=5, overlap=2):
                        if is_valid_chunk(chunk):
                            all_chunks.append(chunk)
        
        else:
            raise ValueError(f"Unsupported file type: {ext}")
        
        logger.info(f"Total chunks created: {len(all_chunks)}")
        
        if not all_chunks:
            logger.warning("No valid chunks found in document")
            return {"status": "ok", "chunks": 0, "message": "No valid content to process"}
        
        # Generate embeddings
        logger.info("Generating embeddings...")
        embeddings = embedder.encode(all_chunks, show_progress_bar=True, convert_to_numpy=True)
        
        # Deduplicate within upload
        deduped_chunks, deduped_embeddings = deduplicate_embeddings(
            embeddings, all_chunks, threshold=SIMILARITY_THRESHOLD
        )
        
        # Check for duplicates in Qdrant
        # Check for duplicates in Qdrant
        unique_chunks = []
        unique_embeddings = []
        
        for chunk, emb in zip(deduped_chunks, deduped_embeddings):
            try:
                # FIXED: Use query_points instead of search
                search_results = client.query_points(
                    collection_name=COLLECTION,
                    query=emb.tolist(),
                    limit=1,
                    with_payload=False
                ).points
                
                if not search_results or search_results[0].score < SIMILARITY_THRESHOLD:
                    unique_chunks.append(chunk)
                    unique_embeddings.append(emb)
            except Exception as e:
                logger.warning(f"Error checking duplicate: {e}")
                unique_chunks.append(chunk)
                unique_embeddings.append(emb)
        
        logger.info(f"Unique chunks to upload: {len(unique_chunks)}")
        
        if not unique_chunks:
            return {
                "status": "ok",
                "chunks": 0,
                "message": "All chunks already exist in database"
            }
        
        # Upload to Qdrant
        ids = [str(uuid.uuid4()) for _ in range(len(unique_chunks))]
        payloads = [{"source_file": filename, "text": t} for t in unique_chunks]
        points = [
            PointStruct(id=i, vector=v.tolist(), payload=p)
            for i, v, p in zip(ids, unique_embeddings, payloads)
            if p["text"].strip()
        ]
        
        total_uploaded = 0
        for start in range(0, len(points), BATCH_SIZE):
            batch = points[start:start + BATCH_SIZE]
            try:
                client.upsert(collection_name=COLLECTION, points=batch)
                total_uploaded += len(batch)
                logger.info(f"Uploaded batch: {total_uploaded}/{len(points)}")
            except Exception as e:
                logger.error(f"Batch upload failed: {e}")
                continue
        
        logger.info(f"✓ Upload complete: {total_uploaded} chunks added")
        
        return {
            "status": "ok",
            "chunks": total_uploaded,
            "message": f"{total_uploaded} new chunks added, duplicates skipped"
        }
    
    except Exception as e:
        logger.error(f"Document upload failed: {e}")
        raise Exception(f"Failed to process document: {e}")

def query_rag(
    question: str,
    top_k: int = DEFAULT_TOP_K,
    score_threshold: float = DEFAULT_SCORE_THRESHOLD
) -> Dict[str, Any]:
    """
    Query the RAG system with a question.
    
    Args:
        question: User's question
        top_k: Number of top results to retrieve
        score_threshold: Minimum similarity score
        
    Returns:
        Dict: Answer, citations, and retrieved chunks
    """
    try:
        # Initialize services
        embedder = initialize_embedder()
        client = initialize_qdrant()
        
        logger.info(f"Processing query: {question[:100]}...")
        
        # Generate query embedding
        q_vec = embedder.encode([question], convert_to_numpy=True)[0].tolist()
        
        # Search Qdrant
        logger.info(f"Searching Qdrant (top_k={top_k}, threshold={score_threshold})...")
        results = client.query_points(
            collection_name=COLLECTION,
            query=q_vec,
            limit=top_k,
            with_payload=True,
            score_threshold=None  # CHANGED: Don't filter by score in the query itself
        ).points
        
        # Log all scores for debugging
        logger.info(f"Retrieved {len(results)} results with scores: {[r.score for r in results]}")
        
        # Filter by score threshold AFTER retrieval with more lenient approach
        if results:
            # CHANGED: Use adaptive threshold - if no results meet threshold, use top result anyway
            filtered_results = [r for r in results if r.score >= score_threshold]
            
            if not filtered_results:
                logger.warning(f"No results above threshold {score_threshold}. Using top {min(3, len(results))} results anyway.")
                filtered_results = results[:min(3, len(results))]  # Use at least top 3 results
            
            results = filtered_results
        
        logger.info(f"Using {len(results)} chunks after filtering")
        
        if not results:
            return {
                "answer": "I couldn't find relevant information to answer your question.",
                "citations": [],
                "chunks": []
            }
        
        # Prepare context
        context_chunks = [r.payload.get('text', '') for r in results]
        context = "\n\n".join(context_chunks)
        
        # Try Mistral first, fallback to OpenAI
        answer = ""
        try:
            answer = ask_mistral(context, question)
            if not answer:
                raise Exception("Empty response from Mistral")
            logger.info("✓ Using Mistral answer")
        except Exception as e:
            logger.warning(f"Mistral failed ({e}), falling back to OpenAI")
            try:
                answer = ask_openai(context, question)
                if not answer:
                    raise Exception("Empty response from OpenAI")
                logger.info("✓ Using OpenAI answer")
            except Exception as e2:
                logger.error(f"Both Mistral and OpenAI failed: {e2}")
                answer = "Error: Unable to generate answer from AI models."
        
        # Extract unique citations
        seen_files = set()
        unique_citations = []
        chunks_info = []
        
        for hit in results:
            fname = hit.payload.get('source_file', '')
            if fname and fname not in seen_files:
                unique_citations.append(fname)
                seen_files.add(fname)
            
            chunks_info.append({
                "score": hit.score,
                "file": fname,
                "chunk": hit.payload.get('text', '')[:200]
            })
        
        return {
            "answer": answer,
            "citations": unique_citations,
            "chunks": chunks_info
        }
    
    except Exception as e:
        logger.error(f"Query failed: {e}")
        raise Exception(f"Failed to process query: {e}")

# ============================================================================
# FASTAPI APPLICATION
# ============================================================================

app = FastAPI(
    title="RAG Backend API",
    description="Production-ready RAG system with document processing and Q&A",
    version="1.0.0"
)

# Mount static files if frontend directory exists
if os.path.exists(FRONTEND_DIR):
    try:
        app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")
        logger.info(f"✓ Static files mounted from: {FRONTEND_DIR}")
    except Exception as e:
        logger.warning(f"Could not mount static files: {e}")


@app.get("/")
def serve_index():
    """Serve the frontend index.html"""
    try:
        index_path = os.path.join(FRONTEND_DIR, "index.html")
        if os.path.exists(index_path):
            return FileResponse(index_path)
        else:
            return {"message": "RAG API is running", "docs": "/docs"}
    except Exception as e:
        logger.error(f"Error serving index: {e}")
        return {"message": "RAG API is running", "docs": "/docs"}


@app.post("/rag/upload")
async def upload_file_endpoint(file: UploadFile = File(...)):
    """
    Upload and process a document (PDF, TXT, or XLSX).
    
    Returns:
        JSON with status, number of chunks added, and message
    """
    temp_file_path = None
    try:
        # Validate file type
        ext = file.filename.lower().split('.')[-1]
        if ext not in ['pdf', 'txt', 'xlsx']:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type: {ext}. Supported: pdf, txt, xlsx"
            )
        
        # Save uploaded file
        temp_file_path = os.path.join(UPLOAD_DIR, file.filename)
        with open(temp_file_path, "wb") as buffer:
            buffer.write(await file.read())
        
        logger.info(f"File uploaded: {file.filename}")
        
        # Process document
        document_id = str(uuid.uuid4()) 
        result = upload_document(temp_file_path, file.filename)
        
        return JSONResponse(content=result)
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Upload endpoint error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Optional: Clean up temporary file
        # if temp_file_path and os.path.exists(temp_file_path):
        #     try:
        #         os.unlink(temp_file_path)
        #     except:
        #         pass
        pass


@app.post("/query/")
async def query_endpoint(
    question: str = Form(...),
    top_k: int = Form(DEFAULT_TOP_K),
    score_threshold: float = Form(DEFAULT_SCORE_THRESHOLD)
):
      
    """
    Query the RAG system with a question.
    
    Args:
        question: The question to answer
        top_k: Number of top chunks to retrieve
        score_threshold: Minimum similarity score (0.0-1.0)
        
    Returns:
        JSON with answer, citations, and chunk information
    """
    
    try:
        if not question or not question.strip():
            raise HTTPException(status_code=400, detail="Question cannot be empty")
        
        result = query_rag(
            question=question,
            top_k=top_k,
            score_threshold=score_threshold
        )
        
        return JSONResponse(content=result)
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Query endpoint error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


from pydantic import BaseModel

class ChatRequest(BaseModel):
    message: str
    document_id: str | None = None


@app.post("/chat")
async def chat_endpoint(req: ChatRequest):
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    result = query_rag(req.message)

    return {
        "answer": result["answer"]
    }



@app.get("/health")
async def health_check():
    """Health check endpoint"""
    try:
        status = {
            "status": "healthy",
            "embedder_loaded": embedder is not None,
            "qdrant_connected": qdrant_client is not None,
            "openai_configured": bool(OPENAI_API_KEY),
            "ollama_url": OLLAMA_API_URL
        }
        
        # Try to ping Qdrant
        if qdrant_client:
            try:
                collections = qdrant_client.get_collections()
                status["qdrant_collections"] = len(collections.collections)
            except Exception as e:
                status["qdrant_error"] = str(e)
        
        return status
    except Exception as e:
        logger.error(f"Health check error: {e}")
        return {"status": "unhealthy", "error": str(e)}


# ============================================================================
# HELPER WRAPPER FUNCTION
# ============================================================================

def simple_rag_query(document_path: str, question: str) -> str:


    """
    Simple wrapper function to upload a document and query it.
    
    This is a convenience function for quick RAG operations without
    needing to interact with the FastAPI endpoints.
    
    Args:
        document_path: Path to the document file (pdf, txt, or xlsx)
        question: Question to ask about the document
        
    Returns:
        str: Answer to the question
        
    
        """
    try:
        if not os.path.exists(document_path):
            raise FileNotFoundError(f"Document not found: {document_path}")
        
        filename = os.path.basename(document_path)
        
        # Upload document
        logger.info(f"Uploading document: {filename}")
        upload_result = upload_document(document_path, filename)
        logger.info(f"Upload result: {upload_result['message']}")
        
        # Query the document
        logger.info(f"Querying: {question}")
        result = query_rag(question)
        
        return result['answer']
    
    except Exception as e:
        logger.error(f"Simple RAG query failed: {e}")
        return f"Error: {e}"


# ============================================================================
# MAIN EXECUTION
# ============================================================================
# ============================================================================
# MAIN EXECUTION
# ============================================================================

if __name__ == "__main__":
    import sys
    
    print("=" * 70)
    print("RAG Backend - Production Ready")
    print("=" * 70)
    
    # Validate configuration
    config_errors = []
    if not QDRANT_URL:
        config_errors.append("QDRANT_URL not set")
    if not QDRANT_API_KEY:
        config_errors.append("QDRANT_API_KEY not set")
    if not OPENAI_API_KEY:
        config_errors.append("OPENAI_API_KEY not set (required for fallback)")
    
    if config_errors:
        print("\n⚠️  Configuration Issues:")
        for error in config_errors:
            print(f"  - {error}")
        print("\nPlease set these in your .env file")
        print("=" * 70)
    
    # Check command line arguments
    if len(sys.argv) > 1:
        if sys.argv[1] == "--test":
            # Test mode
            print("\nRunning health check...")
            try:
                initialize_embedder()
                initialize_qdrant()
                print("✓ All systems initialized successfully")
            except Exception as e:
                print(f"✗ Initialization failed: {e}")
                sys.exit(1)
        
        elif sys.argv[1] == "--api":
            # Start API server
            import uvicorn
            api_port = int(os.getenv("PORT", "8003"))
            print("\n" + "=" * 70)
            print("Starting FastAPI server...")
            print(f"API Documentation: http://localhost:{api_port}/docs")
            print("=" * 70)
            uvicorn.run(app, host="0.0.0.0", port=api_port)
        
        elif sys.argv[1] == "--query" and len(sys.argv) >= 4:
            # Query mode: python main.py --query <document_path> <question>
            document_path = sys.argv[2]
            question = " ".join(sys.argv[3:])
            
            print(f"\n📄 Document: {document_path}")
            print(f"❓ Question: {question}")
            print("\n" + "=" * 70)
            
            try:
                answer = simple_rag_query(document_path, question)
                print(f"\n💡 Answer:\n{answer}")
            except Exception as e:
                print(f"\n✗ Error: {e}")
                sys.exit(1)
        
        elif os.path.isfile(sys.argv[1]):
            # Direct file upload and interactive query mode
            document_path = sys.argv[1]
            
            if not os.path.exists(document_path):
                print(f"✗ File not found: {document_path}")
                sys.exit(1)
            
            print(f"\n📄 Processing document: {document_path}")
            print("=" * 70)
            
            try:
                # Upload document
                filename = os.path.basename(document_path)
                print("\n🔄 Uploading and processing document...")
                upload_result = upload_document(document_path, filename)
                print(f"✓ {upload_result['message']}")
                
                # Interactive query mode
                print("\n" + "=" * 70)
                print("💬 Interactive Query Mode")
                print("=" * 70)
                print("Type your questions (or 'exit' to quit)\n")
                
                while True:
                    question = input("❓ Your question: ").strip()
                    
                    if question.lower() in ['exit', 'quit', 'q']:
                        print("\n👋 Goodbye!")
                        break
                    
                    if not question:
                        continue
                    
                    try:
                        print("\n🔍 Searching for answer...\n")
                        result = query_rag(question)
                        print(f"💡 Answer:\n{result['answer']}\n")
                        
                        if result['citations']:
                            print(f"📚 Sources: {', '.join(result['citations'])}\n")
                        
                        print("-" * 70 + "\n")
                    except Exception as e:
                        print(f"✗ Error: {e}\n")
                
            except Exception as e:
                print(f"\n✗ Error processing document: {e}")
                sys.exit(1)
        
        else:
            print(f"\nUnknown argument: {sys.argv[1]}")
            print("\nUsage:")
            print("  python main.py --test                          # Test initialization")
            print("  python main.py --api                           # Start API server")
            print("  python main.py <document.pdf>                  # Upload and query interactively")
            print("  python main.py --query <document.pdf> <question>  # One-time query")
            print("\nExamples:")
            print('  python main.py test.pdf')
            print('  python main.py --query test.pdf "What is the summary?"')
    else:
        print("\nUsage:")
        print("  python main.py --test                          # Test initialization")
        print("  python main.py --api                           # Start API server")
        print("  python main.py <document.pdf>                  # Upload and query interactively")
        print("  python main.py --query <document.pdf> <question>  # One-time query")
        print("\nExamples:")
        print('  python main.py test.pdf')
        print('  python main.py --query test.pdf "What is the summary?"')
        print("\nOr import and use programmatically:")
        print("  from main import simple_rag_query")
        print('  answer = simple_rag_query("doc.pdf", "What is this about?")')