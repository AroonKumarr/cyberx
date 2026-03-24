from pydantic import BaseModel

from typing import List, Optional

class AgentCreate(BaseModel):
    name: str
    role: str
    system_prompt: str
    tools: List[str] = []
    memory_enabled: bool = True

    