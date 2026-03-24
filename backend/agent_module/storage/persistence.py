"""Persist dynamically created agents to storage/agents.json."""
import json
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from agent_module.agents.base_agent import CyberAgent

STORAGE_PATH = Path(__file__).resolve().parent / "agents.json"


def persist_agent(agent: "CyberAgent", path: Path | None = None) -> None:
    """Append or update an agent in agents.json (keyed by agent_id)."""
    p = path or STORAGE_PATH
    try:
        p.parent.mkdir(parents=True, exist_ok=True)
        data = {}
        if p.exists():
            with open(p, "r", encoding="utf-8") as f:
                data = json.load(f)
        data[agent.agent_id] = {
            "name": agent.name,
            "role": agent.role,
            "system_prompt": agent.system_prompt,
            "tools": getattr(agent, "tools", []) or [],
        }
        with open(p, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
    except Exception as e:
        print(f"[Persist] Failed to save agent {agent.agent_id}: {e}")
