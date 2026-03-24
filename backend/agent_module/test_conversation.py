import requests
import time

conversation_id = "fcf22e30-f361-4619-8eeb-9674a22609e0"

# Wait until conversation is finished / waiting for summary
for _ in range(10):
    resp = requests.get(f"http://localhost:8000/conversations/{conversation_id}")
    data = resp.json()
    if data["status"] != "running":
        break
    time.sleep(1)

# End conversation
end_resp = requests.post(f"http://localhost:8000/conversations/{conversation_id}/end", json={})
end_data = end_resp.json()

if "summary" in end_data:
    print("Conversation summary:", end_data["summary"])
else:
    print("Error ending conversation:", end_data)
