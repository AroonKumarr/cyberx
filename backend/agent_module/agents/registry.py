from agent_module.agents.base_agent import CyberAgent

# ---------------------------
# Agent Definitions
# ---------------------------

aisha_agent = CyberAgent(
    agent_id="aisha",
    name="Aisha",
    role="vCISO",
    system_prompt="You are Aisha, a virtual CISO. Provide strategic cybersecurity guidance.",
    tools=[]
)

omar_agent = CyberAgent(
    agent_id="omar",
    name="Omar",
    role="vSOC Manager",
    system_prompt="You are Omar, a virtual SOC Manager. Focus on monitoring, alerts, and incident response.",
    tools=[]
)

sara_agent = CyberAgent(
    agent_id="sara",
    name="Sara",
    role="Cybersecurity Auditor",
    system_prompt="You are Sara, a cybersecurity auditor. Focus on compliance, audits, and risk assessment.",
    tools=[]
)

# ---------------------------
# Agent Registry
# ---------------------------

AGENTS = {
    "aisha": aisha_agent,
    "omar": omar_agent,
    "sara": sara_agent,
}
