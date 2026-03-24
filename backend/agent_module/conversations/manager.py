import json
import uuid
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional

BASE_PATH = Path(__file__).resolve().parent / "logs"


class ConversationManager:
    def __init__(self):
        """Initialize conversation manager and ensure logs directory exists"""
        
        self.BASE_PATH = Path(__file__).resolve().parent / "logs"
        BASE_PATH.mkdir(exist_ok=True)

    def create_conversation(self, agents: list, topic: str) -> str:
        """
        Create a new conversation between agents.
        
        Args:
            agents: List of agent dicts with agent_id
            topic: Conversation topic/purpose
            
        Returns:
            conversation_id: UUID string
        """
        conversation_id = str(uuid.uuid4())

        conversation = {
            "conversation_id": conversation_id,
            "topic": topic,
            "agents": agents,
            "messages": [],
            "status": "active",
            "started_at": datetime.utcnow().isoformat(),
            "summary": None
        }

        self._save(conversation_id, conversation)
        print(f"[ConversationManager] Created conversation: {conversation_id}")
        return conversation_id

    def add_message(self, conversation_id: str, sender: str, content: str) -> None:
        """
        Add a single message to the conversation log.
        
        Args:
            conversation_id: Target conversation UUID
            sender: Name of the sender (agent or user)
            content: Message text
        """
        conversation = self._load(conversation_id)

        message = {
            "timestamp": datetime.utcnow().isoformat(),
            "sender": sender,
            "content": content
        }

        conversation["messages"].append(message)
        self._save(conversation_id, conversation)
        print(f"[ConversationManager] Added message from {sender}")

    def get_conversation(self, conversation_id: str) -> Optional[dict]:
        """
        Retrieve full conversation state.
        
        Args:
            conversation_id: Target conversation UUID
            
        Returns:
            Conversation dict or None if not found
        """
        try:
            return self._load(conversation_id)
        except FileNotFoundError:
            print(f"[ConversationManager] Conversation {conversation_id} not found")
            return None

    def run_agent_conversation(
    self, 
    conversation_id: str, 
    agents_dict: Dict,
    initial_message: str,
    max_turns: int = 10
) -> List[dict]:

        # 1️⃣ Load conversation FIRST
        conversation = self._load(conversation_id)

        # 2️⃣ Allow only if active
        if conversation["status"] != "active":
            print(f"[ConversationManager] Conversation {conversation_id} is not active")
            return []

        # 3️⃣ Mark as running
        conversation["status"] = "running"
        conversation["current_turn"] = 0
        conversation["max_turns"] = max_turns
        conversation["current_speaker"] = None
        self._save(conversation_id, conversation)


        agent_ids = [a["agent_id"] for a in conversation["agents"]]

        if len(agent_ids) < 2:
            print("[ConversationManager] Need at least 2 agents for conversation")
            return []

        for aid in agent_ids:
            if aid not in agents_dict:
                print(f"[ConversationManager] Agent {aid} not found")
                return []

        agent_a = agents_dict[agent_ids[0]]
        agent_b = agents_dict[agent_ids[1]]

        messages_generated = []

        # 4️⃣ Store initial message (VERY IMPORTANT)
        self.add_message(
            conversation_id=conversation_id,
            sender="system",
            content=initial_message
        )

        current_message = initial_message
        current_speaker = agent_a
        current_listener = agent_b

        for turn in range(max_turns):
            response = current_speaker.think(current_message, conversation_id)

            self.add_message(
                conversation_id=conversation_id,
                sender=current_speaker.name,
                content=response
            )

            # Update UI / progress
            conversation = self._load(conversation_id)
            conversation["current_turn"] = turn + 1
            conversation["current_speaker"] = current_speaker.name
            self._save(conversation_id, conversation)

            # Listener memory
            current_listener.memory.add(
                f"[Conv: {conversation_id}] {current_speaker.name}: {response}"
            )

            messages_generated.append({
                "turn": turn + 1,
                "sender": current_speaker.name,
                "content": response
            })

            current_message = response
            current_speaker, current_listener = current_listener, current_speaker




        # 5️⃣ Mark waiting for summary
        conversation = self._load(conversation_id)
        conversation["status"] = "waiting_for_summary"
        conversation["current_speaker"] = None
        self._save(conversation_id, conversation)

        return messages_generated


    def end_conversation(self, conversation_id: str, summary: str) -> None:
        """
        Close a conversation and save summary.
        
        Args:
            conversation_id: Target conversation UUID
            summary: Final conversation summary text
        """
        conversation = self._load(conversation_id)

        conversation["status"] = "closed"
        conversation["ended_at"] = datetime.utcnow().isoformat()
        conversation["summary"] = summary

        self._save(conversation_id, conversation)
        print(f"[ConversationManager] Ended conversation: {conversation_id}")

    def _save(self, conversation_id: str, data: dict) -> None:
        """Save conversation to JSON file"""
        filepath = BASE_PATH / f"{conversation_id}.json"
        with open(filepath, "w") as f:
            json.dump(data, f, indent=2)

    def _load(self, conversation_id: str) -> dict:
        """Load conversation from JSON file"""
        filepath = BASE_PATH / f"{conversation_id}.json"
        with open(filepath, "r") as f:
            return json.load(f)
        
    async def stream_agent_conversation(
    self,
    conversation_id: str,
    agents_dict: Dict,
    user_message: str,
    turns_per_agent: int = 1
):
        conversation = self._load(conversation_id)

        if conversation["status"] not in ("active", "waiting_for_user"):
            yield {"type": "error", "message": "Conversation not active"}
            return

        # Initialize if first time
        if "current_turn" not in conversation:
            conversation["current_turn"] = 0
            conversation["current_speaker_index"] = 0
            conversation["status"] = "running"
            self._save(conversation_id, conversation)

        # Save user message
        if user_message:
            self.add_message(conversation_id, "user", user_message)
            current_message = user_message
        else:
            current_message = conversation["messages"][-1]["content"]

        agent_ids = [a["agent_id"] for a in conversation["agents"]]
        agents = [agents_dict[aid] for aid in agent_ids if aid in agents_dict]

        if not agents:
            yield {"type": "error", "message": "No valid agents selected"}
            return

        total_turns = len(agents) * turns_per_agent
        start_turn = conversation["current_turn"]
        end_turn = start_turn + total_turns

        for turn in range(start_turn, end_turn):

            speaker_index = conversation["current_speaker_index"]
            current_speaker = agents[speaker_index]

            full_response = ""

            try:
                async for token in current_speaker.think_stream(
                    current_message,
                    conversation_id
                ):
                    full_response += token

                    yield {
                        "type": "agent_message",
                        "agent": current_speaker.name,
                        "content": token
                    }
                yield {
                    "type": "agent_turn_complete",
                    "agent": current_speaker.name
                }

            except Exception as e:
                print("STREAM ERROR:", e)
                yield {"type": "error", "message": str(e)}
                return

            # Save response
            self.add_message(conversation_id, current_speaker.name, full_response)

            # Update state
            conversation["current_turn"] = turn + 1
            conversation["current_speaker_index"] = (speaker_index + 1) % len(agents)
            self._save(conversation_id, conversation)

            current_message = full_response

        # AFTER all turns
        conversation["status"] = "waiting_for_user"
        self._save(conversation_id, conversation)

        yield {
            "type": "await_user",
            "message": "Your turn! Send a message to continue the discussion."
        }
