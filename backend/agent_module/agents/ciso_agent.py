from openai import OpenAI
from typing import Generator

client = OpenAI()

class CISOAgent:
    def __init__(self):
        self.system_prompt = (
            "You are a virtual Chief Information Security Officer (vCISO). "
            "Provide clear, practical, and business-focused cybersecurity guidance. "
            "If document context is provided, prioritize it. "
            "Use markdown formatting in your responses: "
            "- Use ## for section headings "
            "- Use bullet points (- or *) for lists "
            "- Use **bold** for emphasis "
            "- Use numbered lists (1. 2. 3.) for steps "
            "- Use code blocks for technical content"
        )

    def generate(self, user_message: str, rag_context: str | None = None) -> str:
        messages = [
            {"role": "system", "content": self.system_prompt}   
        ]

        if rag_context:
            messages.append({
                "role": "system",
                "content": f"Context from internal documents:\n{rag_context}"
            })

        messages.append({"role": "user", "content": user_message})

        # ✅ synchronous call
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=messages,
            temperature=0.3
        )

        return response.choices[0].message.content

    def generate_stream(self, user_message: str, rag_context: str | None = None) -> Generator[str, None, None]:
        """Stream the response token by token."""
        messages = [
            {"role": "system", "content": self.system_prompt}   
        ]

        if rag_context:
            messages.append({
                "role": "system",
                "content": f"Context from internal documents:\n{rag_context}"
            })

        messages.append({"role": "user", "content": user_message})

        # ✅ streaming call
        stream = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=messages,
            temperature=0.3,
            stream=True
        )

        for chunk in stream:
            if chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content
