import chromadb

class AgentMemory:
    def __init__(self, agent_id: str):
        # use lowercase 'client'
        self.client = chromadb.Client()
        self.collection = self.client.get_or_create_collection(
            name=f"agent_{agent_id}"
        )

    def add(self, text: str):
        self.collection.add(
            documents=[text],
            ids=[str(len(self.collection.get()['ids']))]
        )
    
    def search(self, query: str, n_results: int = 3):
        return self.collection.query(
            query_texts=[query],
            n_results=n_results
        )
