from typing import List
from agent_module.agents.registry import AGENTS
import asyncio

MAX_ROUNDS = 3

async def run_multi_agent_discussion(
    topic: str,
    selected_agents: List[str],
    websocket,
    conversation_id: str
):
    """
    Run round-robin discussion between agents.
    """

    # Convert agent names to objects
    agents = [AGENTS[a] for a in selected_agents if a in AGENTS]

    if not agents:
        await websocket.send_json({
            "type": "error",
            "message": "No valid agents selected"
        })
        return

    current_input = topic

    # --- Discussion loop ---
    for round_num in range(MAX_ROUNDS):
        for agent in agents:

            async for token in agent.think_stream(
                user_message=current_input,
                conversation_id=conversation_id
            ):
                await websocket.send_json({
                    "type": "agent_message",
                    "agent": agent.name,
                    "content": token
                })

            # Next agent gets previous agent's full answer
            current_input = f"{agent.name} said: {current_input}"

    await websocket.send_json({
        "type": "conversation_complete"
    })
