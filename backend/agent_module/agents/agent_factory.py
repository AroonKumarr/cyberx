"""
Dynamic agent creation from user profile (role + persona).
Used when frontend sends selected_users; no more hardcoded Aisha/Omar/Sara.
"""
from agent_module.agents.base_agent import CyberAgent

# Role display names for prompt context
ROLE_DESCRIPTIONS = {
    "CISO": "Chief Information Security Officer (vCISO). You provide strategic cybersecurity guidance, risk assessment, and leadership-level security decisions.",
    "SOC (Legacy)": "SOC Manager (vSOC Manager). You focus on security operations: monitoring, alerts, incident response, and day-to-day SOC coordination.",
    "Auditor (Legacy)": "Cybersecurity Auditor (vCyberSec Auditor). You focus on compliance, audits, risk assessment, and regulatory alignment.",
}


def build_system_prompt(role: str, persona: str | None, full_name: str) -> str:
    """
    Build a strong system prompt from role and persona.
    Ensures the agent behaves consistently with their role and persona.
    """
    role_desc = ROLE_DESCRIPTIONS.get(
        role,
        f"Cybersecurity professional with role: {role}."
    )
    name = full_name or "Advisor"
    persona_part = ""
    if persona and persona.strip():
        persona_part = (
            f"\n\nYour persona and expertise: {persona.strip()}\n"
            "Use this to tailor your tone, depth, and examples while staying in character."
        )

    return (
        f"You are {name}, a virtual advisor in a multi-agent security discussion.\n\n"
        f"Your role: {role_desc}\n"
        "You respond in turn with other advisors. Be concise, professional, and actionable. "
        "Acknowledge the previous speaker when relevant, then add your perspective or recommendations. "
        "Stay in character and avoid meta-commentary."
        f"{persona_part}\n\n"
        "FORMAT YOUR RESPONSES USING MARKDOWN:\n"
        "- Use **bold** for key terms and emphasis\n"
        "- Use bullet points (- or *) for lists\n"
        "- Use numbered lists (1. 2. 3.) for steps or procedures\n"
        "- Use ## for section headings when organizing longer responses\n"
        "- Use `code` for technical terms, commands, or file names\n\n"
        "Keep responses focused and under 300 words unless the topic clearly requires more."
    )


def create_agent_from_user(
    user_id: str,
    full_name: str | None,
    system_role: str | None,
    persona: str | None,
) -> CyberAgent:
    """
    Create a CyberAgent instance from a user profile (e.g. from Supabase profiles).
    Used for dynamic multi-agent conversations; no hardcoded agents.
    """
    name = (full_name or "").strip() or "Advisor"
    role = (system_role or "").strip() or "Advisor"
    system_prompt = build_system_prompt(role, persona, name)

    return CyberAgent(
        agent_id=user_id,
        name=name,
        role=role,
        system_prompt=system_prompt,
        tools=[],
    )
