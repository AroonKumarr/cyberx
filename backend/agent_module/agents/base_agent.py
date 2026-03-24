from openai import OpenAI
from agent_module.memory.chroma_store import AgentMemory
import os
from typing import Optional

# Load env from .env if available (won't crash if dotenv missing)
try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

class CyberAgent:
    def __init__(self, agent_id: str, name: str, role: str, system_prompt: str, tools: list):
        self.agent_id = agent_id
        self.name = name
        self.role = role
        self.system_prompt = system_prompt
        self.tools = tools
        self.memory = AgentMemory(agent_id)

        # Prefer project-based auth; support older env var naming
        api_key = os.getenv("OPENAI_API_KEY")
        project = os.getenv("OPENAI_PROJECT_ID") or os.getenv("OPENAI_PROJECT")

        kwargs = {"api_key": api_key}
        if project:
            kwargs["project"] = project

        self.llm = OpenAI(**kwargs)

    def think(self, user_message: str, conversation_id: Optional[str] = None) -> str:
        """
        Generate a response to the user message using OpenAI.
        
        Args:
            user_message: The input message to respond to
            conversation_id: Optional conversation context for memory
            
        Returns:
            The agent's response text
        """
        # Store incoming message in agent's memory
        memory_context = f"[Conv: {conversation_id}] " if conversation_id else ""
        self.memory.add(f"{memory_context}User: {user_message}")

        try:
            # Call OpenAI API (FIXED: completions not completion)
            response = self.llm.chat.completions.create(
                model="gpt-4.1-mini",  # Changed from "gpt-4.1" to valid model
                messages=[
                    {"role": "system", "content": self.system_prompt},
                    {"role": "user", "content": user_message}
                ],
                temperature=0.7,
                max_tokens=500
            )

            answer = response.choices[0].message.content

            # Store agent's response in memory
            self.memory.add(f"{memory_context}{self.name}: {answer}")

            return answer

        except Exception as e:
            error_msg = f"Error generating response: {str(e)}"
            print(f"[{self.name}] {error_msg}")
            return f"I apologize, I encountered an error: {str(e)}"

    def get_info(self) -> dict:
        """Return agent metadata"""
        return {
            "agent_id": self.agent_id,
            "name": self.name,
            "role": self.role,
            "tools": self.tools

        }
    async def think_stream(self, user_message: str, conversation_id: Optional[str] = None):
        """
        Stream tokens from OpenAI instead of waiting for full response.
        """
        memory_context = f"[Conv: {conversation_id}] " if conversation_id else ""
        self.memory.add(f"{memory_context}User: {user_message}")

        try:
            stream = self.llm.chat.completions.create(
                model="gpt-4.1-mini",
                messages=[
                    {"role": "system", "content": self.system_prompt},
                    {"role": "user", "content": user_message}
                ],
                temperature=0.7,
                max_tokens=500,
                stream=True
            )

            full_answer = ""

            for event in stream:
                delta = event.choices[0].delta
                if delta and delta.content:
                    full_answer += delta.content
                    yield delta.content  # 🔥 TOKEN STREAM

            # Save final response to memory
            self.memory.add(f"{memory_context}{self.name}: {full_answer}")

        except Exception as e:
            yield f"[Error: {str(e)}]"