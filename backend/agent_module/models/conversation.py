from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


class ConversationCreate(BaseModel):
    """Request model for creating a new conversation"""
    agent_ids: List[str]
    topic: str


class Message(BaseModel):
    """Individual message in a conversation"""
    timestamp: str
    sender: str
    content: str


class ConversationState(BaseModel):
    """Full state of a conversation"""
    conversation_id: str
    topic: str
    agents: List[dict]
    messages: List[Message]
    status: str
    started_at: str
    ended_at: Optional[str] = None
    summary: Optional[str] = None


class MessageRequest(BaseModel):
    """Request model for adding a message"""
    sender: str
    content: str


class ConversationResponse(BaseModel):
    """Response model for conversation operations"""
    conversation_id: str
    status: str
    message: Optional[str] = None