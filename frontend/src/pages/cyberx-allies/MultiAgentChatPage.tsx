import advisorVciso from "@/assets/cyberx-allies/advisor-vciso.png";
import advisorSoc from "@/assets/cyberx-allies/advisor-soc.png";
import advisorIr from "@/assets/cyberx-allies/advisor-ir.png";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Send, History, Users, Paperclip, Plus, Mic, MicOff, Volume2, VolumeX, Square, Copy, Loader2, Upload } from "lucide-react";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PastChatsSidebar } from "@/components/custom/Chat/PastChatsSidebar";
import { useConversations } from "@/hooks/useConversations";
import { GroupsSidebar } from "@/components/custom/Chat/GroupsSidebar";
import { CreateGroupModal } from "@/components/custom/Chat/CreateGroupModal";
import { ProjectsSidebar } from "@/components/custom/Chat/ProjectsSidebar";
import { CreateProjectModal } from "@/components/custom/Chat/CreateProjectModal";
import { useChatGroups, type ChatGroup } from "@/hooks/useChatGroups";
import { useProjects, type ChatProject } from "@/hooks/useProjects";
import { MarkdownContent } from "@/components/custom/MarkdownContent";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import { useTextToSpeech } from "@/hooks/useTextToSpeech";
import { useToast } from "@/hooks/use-toast";
import { CyberXLayout } from "@/components/cyberx-allies/CyberXLayout";
interface Profile {
  id: string;
  full_name: string | null;
  system_role: string | null;
  persona: string | null;
}

interface Advisor {
  id: string;
  name: string;
  role: string;
  title: string;
  selected: boolean;
  status: "Ready" | "Busy" | "Offline";
}

interface Message {
  id: string;
  type: "system" | "user" | "advisor";
  content: string;
  advisorName?: string;
  advisorRole?: string;
  timestamp: Date;
}

// Advisor id -> system_role mapping (for listing users under each advisor)
const ADVISOR_ID_TO_SYSTEM_ROLE: Record<string, string> = {
  aisha: "CISO",
  omar: "SOC (Legacy)",
  sara: "Auditor (Legacy)",
};

// Avatar config for each advisor role
const ADVISOR_AVATAR_CONFIG: Record<string, { initials: string; glowColor: string; bg: string; tierLabel: string; avatarUrl: string }> = {
  aisha: { initials: "vCI", glowColor: "hsl(267 90% 66%)", bg: "hsla(267,90%,66%,0.15)", tierLabel: "Leadership", avatarUrl: advisorVciso },
  omar:  { initials: "vSO", glowColor: "hsl(193 100% 56%)", bg: "hsla(193,100%,56%,0.12)", tierLabel: "Tier 1",      avatarUrl: advisorSoc },
  sara:  { initials: "vCA", glowColor: "hsl(38 95% 55%)",  bg: "hsla(38,95%,55%,0.13)",  tierLabel: "Tier 2",      avatarUrl: advisorIr },
};

const SUGGESTION_QUESTIONS = [
  "How serious is a Log4Shell-like vulnerability detected in our environment?",
  "Assess risk of exposing our API gateway publicly.",
  "Anomalous SMB traffic from an internal host — what should we do?",
  "Draft an incident response plan for ransomware.",
];

export function MultiAgentChatPage() {
  const streamingByAgent = useRef<Record<string, string>>({});
  /** Accumulates full response content per agent so we can persist when turn completes */
  const streamingContentByAgent = useRef<Record<string, string>>({});
  const conversationIdRef = useRef<string | null>(null);
  /** Track message count for proper sortOrder */
  const messageCountRef = useRef<number>(0);
  const [documentId, setDocumentId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || `http://${window.location.hostname}:8000`;
  const { toast } = useToast();

  // Voice Input (STT)
  const {
    isListening,
    isProcessing: isSTTProcessing,
    transcript,
    startListening,
    stopListening,
    isSupported: isVoiceSupported,
  } = useVoiceInput({ backendUrl: BACKEND_URL });

  // Text to Speech (TTS)
  const {
    speakingId,
    isLoadingAudio,
    speak: speakTTS,
    stop: stopTTS,
  } = useTextToSpeech({ backendUrl: BACKEND_URL });

  // Sync voice transcript to input field
  useEffect(() => {
    if (transcript) {
      setInputValue(transcript);
    }
  }, [transcript]);

  const handleCopy = useCallback(async (content: string) => {
    await navigator.clipboard.writeText(content);
    toast({
      title: "Copied",
      description: "Message copied to clipboard",
    });
  }, [toast]);

  const handleStopAll = useCallback(() => {
    if (isListening) stopListening();
    stopTTS();
  }, [isListening, stopListening, stopTTS]);

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [isPastChatsOpen, setIsPastChatsOpen] = useState(false);
  const [isGroupsOpen, setIsGroupsOpen] = useState(false);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<ChatGroup | null>(null);
  const [isProjectsOpen, setIsProjectsOpen] = useState(false);
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [activeProject, setActiveProject] = useState<ChatProject | null>(null);
  
  const { 
    createConversation,   
    addMessage, 
    useConversationMessages,
    updateConversationTitle,
    getLatestConversationForGroup,
    isCreatingConversation,
    isAddingMessage 
  } = useConversations();
  const { isCreating: isCreatingGroup, createGroup } = useChatGroups();
  const { isCreating: isCreatingProject, createProject } = useProjects();
  
  // Load messages for selected conversation
  const { data: dbMessages = [] } = useConversationMessages(selectedConversationId);

  // Single Supabase query to fetch all profiles (primary role only, no secondary roles)
  const { data: profiles = [] } = useQuery({
    queryKey: ["profiles-for-advisors"],
    queryFn: async (): Promise<Profile[]> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, system_role, persona");
      if (error) throw error;
      return ((data ?? []) as unknown) as Profile[];
    },
  });

  // Checked user IDs (under each advisor): these are the users whose agents will be created and used when sending
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());

  const handleUserCheck = (userId: string) => {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  // Selected users for send: profile data for backend to create agents (role + persona)
  const selectedUsersForSend = useMemo(
    () => profiles.filter((p) => selectedUserIds.has(p.id)),
    [profiles, selectedUserIds]
  );

  // Three advisors (roles): vCISO, vSOC Manager, vCyberSec Auditor
  const [advisors, setAdvisors] = useState<Advisor[]>([
    // Default all advisors to selected (ON)
    { id: "aisha", name: "", role: "vCISO", title: "vCISO", selected: true, status: "Ready" },
    { id: "omar", name: "", role: "vSOC Manager", title: "vSOC Manager", selected: true, status: "Ready" },
    { id: "sara", name: "", role: "vCyberSec Auditor", title: "vCyberSec Auditor", selected: true, status: "Ready" },
  ]);
  // change 01
  const [agentActivity, setAgentActivity] = useState<
    Record<string, "idle" | "thinking" | "done">
  >({});
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      type: "system",
      content: 'Welcome. Select advisors on the left, then ask a security question (e.g., "Draft an incident response plan for ransomware").',
      timestamp: new Date(),
    },
  ]);

  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // WebSocket reference
  const wsRef = useRef<WebSocket | null>(null);

  // Keep refs in sync so WebSocket handler always has current values
  useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);

  // Update message count ref when messages change - but exclude welcome/system messages
  useEffect(() => {
    // Count only messages that are saved to DB (user and advisor messages, not system/welcome)
    const dbMessageCount = messages.filter(m => m.type === "user" || m.type === "advisor").length;
    messageCountRef.current = dbMessageCount;
  }, [messages]);

  useEffect(() => {
    const wsUrl = (import.meta.env.VITE_BACKEND_URL || `http://${window.location.hostname}:8000`).replace(/^http/, 'ws');
    const ws = new WebSocket(`${wsUrl}/ws/multi-agent`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log("[DEBUG] WebSocket connected");
      console.log("[DEBUG] Current conversationId:", conversationIdRef.current);
    };

  ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log(`[DEBUG] WebSocket message received:`, data.type, data.agent || '');

  // ✅ Handle conversation created
  // NOTE: Backend may send a different conversation_id, but we should use the one we created in frontend
  // Only update if we don't have a conversationId yet (shouldn't happen, but be safe)
  if (data.type === "conversation_created") {
    const backendConvId = data.conversation_id;
    const currentConvId = conversationIdRef.current;
    console.log(`[DEBUG] WebSocket: conversation_created from backend, backendConvId: ${backendConvId}, currentConvId: ${currentConvId}`);
    
    // Only update if we don't have a conversationId yet
    // Otherwise, keep using the frontend-created conversation ID
    if (!currentConvId) {
      console.log(`[DEBUG] No current conversationId, using backend's: ${backendConvId}`);
      setConversationId(backendConvId);
      conversationIdRef.current = backendConvId;
    } else {
      console.log(`[DEBUG] Keeping frontend conversationId: ${currentConvId} (ignoring backend's: ${backendConvId})`);
    }
    return;
  }

  // ✅ Handle errors
  if (data.type === "error") {
    setIsLoading(false);
    setMessages(prev => [
      ...prev,
      {
        id: `error-${Date.now()}`,
        type: "system",
        content: data.message,
        timestamp: new Date(),
      }
    ]);
    return;
  }
  // ✅ Handle streaming agent message (before agent_turn_complete so we accumulate content)
  if (data.type === "agent_message") {
    setAgentActivity(prev => ({ ...prev, [data.agent]: "thinking" }));
    const agentName = data.agent;

    // Accumulate full content in ref so we can persist when turn completes
    if (streamingContentByAgent.current[agentName] === undefined) {
      streamingContentByAgent.current[agentName] = "";
    }
    streamingContentByAgent.current[agentName] += data.content ?? "";

    if (!streamingByAgent.current[agentName]) {
      const msgId = crypto.randomUUID();
      streamingByAgent.current[agentName] = msgId;

      setMessages(prev => [
        ...prev,
        {
          id: msgId,
          type: "advisor",
          content: "",
          advisorName: agentName,
          advisorRole: agentName,
          timestamp: new Date(),
        }
      ]);
    }

    const targetId = streamingByAgent.current[agentName];

    setMessages(prev =>
      prev.map(m =>
        m.id === targetId
          ? { ...m, content: m.content + (data.content ?? "") }
          : m
      )
    );
    return;
  }

  // ✅ When agent turn completes: persist full response, set done, clear refs
  if (data.type === "agent_turn_complete") {
    const agentName = data.agent;
    const fullContent = streamingContentByAgent.current[agentName];
    const convId = conversationIdRef.current;

    if (fullContent && convId && fullContent.trim().length > 0) {
      // Use message count ref for accurate sortOrder
      const currentSortOrder = messageCountRef.current;
      
      // Save agent message to Supabase - MUST await this!
      (async () => {
        try {
          console.log(`[DEBUG] Saving agent message from ${agentName}, convId: ${convId}, sortOrder: ${currentSortOrder}, content length: ${fullContent.length}`);
          const savedAgentMessage = await addMessage({
            conversationId: convId,
            sender: agentName,
            role: "advisor",
            content: fullContent,
            sortOrder: currentSortOrder,
          });
          console.log(`[DEBUG] Successfully saved agent message from ${agentName} with ID: ${savedAgentMessage?.id}`);
          // Don't manually increment - let useEffect handle it based on messages array
        } catch (error) {
          console.error(`[ERROR] Failed to save agent message from ${agentName}:`, error);
          if (error instanceof Error) {
            console.error(`[ERROR] Error message:`, error.message);
            console.error(`[ERROR] Error stack:`, error.stack);
          }
          if (error && typeof error === 'object' && 'message' in error) {
            console.error(`[ERROR] Error details:`, JSON.stringify(error, null, 2));
          }
        }
      })();
    } else {
      console.warn(`[WARN] Cannot save agent message: fullContent=${!!fullContent}, convId=${convId}, contentLength=${fullContent?.length || 0}`);
    }

    setAgentActivity(prev => ({ ...prev, [agentName]: "done" }));
    delete streamingByAgent.current[agentName];
    delete streamingContentByAgent.current[agentName];
    return;
  }

  // ✅ Round complete / await user
  if (data.type === "await_user") {
    streamingByAgent.current = {};
    streamingContentByAgent.current = {};
    setAgentActivity({});
    setIsLoading(false);
    return;
  }
};


    ws.onclose = () => console.log("WebSocket disconnected");
    ws.onerror = (err) => console.error("WebSocket error", err);

    return () => {
      ws.close();
    };
  }, []);

  const handleAdvisorToggle = (id: string, checked: boolean) => {
    setAdvisors((prev) =>
      prev.map((advisor) =>
        advisor.id === id ? { ...advisor, selected: checked } : advisor
      )
    );
  };

  const selectedAdvisors = advisors.filter((a) => a.selected);
  const hasSelectedUsers = selectedUsersForSend.length > 0;
  // Dynamic system: require at least one checked user to create agents (no more hardcoded Aisha/Omar/Sara)
  const canSend = hasSelectedUsers;

  // Load conversation messages when a conversation is selected
  useEffect(() => {
    if (selectedConversationId) {
      if (dbMessages.length > 0) {
        // Convert DB messages to UI Message format
        const convertedMessages: Message[] = dbMessages.map((msg) => ({
          id: msg.id,
          type: msg.role === "user" ? "user" : msg.role === "system" ? "system" : "advisor",
          content: msg.content,
          advisorName: msg.role === "advisor" ? msg.sender : undefined,
          advisorRole: msg.role === "advisor" ? msg.sender : undefined,
          timestamp: new Date(msg.created_at),
        }));
        setMessages(convertedMessages);
        // Count only user and advisor messages (not system/welcome)
        const dbMessageCount = convertedMessages.filter(m => m.type === "user" || m.type === "advisor").length;
        messageCountRef.current = dbMessageCount;
        console.log(`[DEBUG] Loaded ${dbMessageCount} DB messages for conversation ${selectedConversationId}`);
      } else {
        // Empty conversation - show welcome message
        setMessages([{
          id: "welcome",
          type: "system",
          content: 'Welcome. Select advisors on the left, then ask a security question (e.g., "Draft an incident response plan for ransomware").',
          timestamp: new Date(),
        }]);
        messageCountRef.current = 1; // Welcome message
      }
      setConversationId(selectedConversationId);
      conversationIdRef.current = selectedConversationId;
    }
  }, [selectedConversationId, dbMessages]);

  // When a group is selected, try to load its latest conversation.
  // If none exists yet, we just set activeGroup and allow handleSend to create
  // the first grouped conversation on first user message.
  const handleSelectGroup = async (group: ChatGroup) => {
    setActiveGroup(group);
    setIsGroupsOpen(false);

    // Pre-select this group's agents so the user can immediately chat
    if (group.selected_agent_ids && group.selected_agent_ids.length > 0) {
      setSelectedUserIds(new Set(group.selected_agent_ids));
    }

    try {
      const conv = await getLatestConversationForGroup(group.id);
      if (conv) {
        setSelectedConversationId(conv.id);
        setConversationId(conv.id);
        conversationIdRef.current = conv.id;
      } else {
        // No conversation yet for this group: reset conversation state,
        // welcome message will show, and first send will create with group_id.
        setSelectedConversationId(null);
        setConversationId(null);
        conversationIdRef.current = null;
        setMessages([
          {
            id: "welcome",
            type: "system",
            content:
              'Welcome. Select advisors on the left, then ask a security question (e.g., "Draft an incident response plan for ransomware").',
            timestamp: new Date(),
          },
        ]);
      }
    } catch (error) {
      console.error("Failed to load latest conversation for group:", error);
    }
  };

  // Don't create conversation on mount - only create when user sends first message

 const handleSend = async () => {
  if (
    !inputValue.trim() ||
    !canSend ||
    !wsRef.current ||
    wsRef.current.readyState !== WebSocket.OPEN
  ) return;

  let currentConversationId = conversationId;

  // Create conversation if it doesn't exist (first message)
  if (!currentConversationId) {
    try {
      const newConv = await createConversation({
        title: null,
        topic: null,
        selected_agent_ids: Array.from(selectedUserIds),
        group_id: activeGroup ? activeGroup.id : null,
      });
      currentConversationId = newConv.id;
      setConversationId(newConv.id);
      conversationIdRef.current = newConv.id;
    } catch (error) {
      console.error("Failed to create conversation:", error);
      return; // Don't send if we can't create conversation
    }
  }

  const userMessage: Message = {
    id: `user-${Date.now()}`,
    type: "user",
    content: inputValue,
    timestamp: new Date(),
  };

  setMessages(prev => [...prev, userMessage]);

  // Save user message to Supabase
  try {
    const currentMessageCount = messageCountRef.current;
    console.log(`[DEBUG] Saving user message, convId: ${currentConversationId}, sortOrder: ${currentMessageCount}, content: "${userMessage.content.substring(0, 50)}..."`);
    
    const savedMessage = await addMessage({
      conversationId: currentConversationId,
      sender: "user",
      role: "user",
      content: userMessage.content,
      sortOrder: currentMessageCount,
    });
    
    console.log(`[DEBUG] Successfully saved user message with ID: ${savedMessage?.id}`);
    // Don't manually increment - let useEffect handle it based on messages array

    // Auto-update conversation title from first user message if title is null
    if (currentMessageCount === 0) {
      // This is the first user message, create a title from it
      const title = userMessage.content.slice(0, 50).trim();
      if (title) {
        try {
          console.log(`[DEBUG] Updating conversation title to: "${title}"`);
          await updateConversationTitle({
            conversationId: currentConversationId,
            title: title.length < userMessage.content.length ? `${title}...` : title,
          });
          console.log(`[DEBUG] Successfully updated conversation title`);
        } catch (error) {
          console.error("[ERROR] Failed to update conversation title:", error);
        }
      }
    }
  } catch (error) {
    console.error("[ERROR] Failed to save user message:", error);
    if (error instanceof Error) {
      console.error("[ERROR] Error message:", error.message);
      console.error("[ERROR] Error stack:", error.stack);
    }
    if (error && typeof error === 'object') {
      console.error("[ERROR] Full error object:", JSON.stringify(error, Object.getOwnPropertyNames(error), 2));
    }
  }

  const payload: Record<string, unknown> = {
    conversation_id: currentConversationId, // Send OUR conversation ID to backend
    message: userMessage.content,
  };
  
  console.log(`[DEBUG] Sending WebSocket message with conversationId: ${currentConversationId}`);
  if (documentId) payload.document_id = documentId;

  payload.selected_users = selectedUsersForSend.map((u) => ({
    id: u.id,
    full_name: u.full_name ?? "",
    system_role: u.system_role ?? "",
    persona: u.persona ?? "",
  }));

  wsRef.current.send(JSON.stringify(payload));

  setInputValue("");
  setIsLoading(true);
};

  

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSelectConversation = (convId: string) => {
    setSelectedConversationId(convId);
    setConversationId(convId);
  };

  const handleNewConversation = async () => {
    try {
      const newConv = await createConversation({
        title: null,
        topic: null,
        selected_agent_ids: Array.from(selectedUserIds),
        group_id: activeGroup ? activeGroup.id : null,
      });
      setSelectedConversationId(null);
      setConversationId(newConv.id);
      conversationIdRef.current = newConv.id;
      setMessages([{
        id: "welcome",
        type: "system",
        content: 'Welcome. Select advisors on the left, then ask a security question (e.g., "Draft an incident response plan for ransomware").',
        timestamp: new Date(),
      }]);
      messageCountRef.current = 0; // Welcome message is not saved to DB, so start at 0
      // Clear any streaming state
      streamingByAgent.current = {};
      streamingContentByAgent.current = {};
    } catch (error) {
      console.error("Failed to create new conversation:", error);
    }
  };

  const handleResetToInitial = () => {
    // Return to the "original" state: no project, no group, no selected agents, welcome message
    setActiveProject(null);
    setActiveGroup(null);
    setSelectedUserIds(new Set());

    setSelectedConversationId(null);
    setConversationId(null);
    conversationIdRef.current = null;

    setMessages([
      {
        id: "welcome",
        type: "system",
        content:
          'Welcome. Select advisors on the left, then ask a security question (e.g., "Draft an incident response plan for ransomware").',
        timestamp: new Date(),
      },
    ]);
    messageCountRef.current = 0;

    // Clear any streaming/agent state so UI is clean
    streamingByAgent.current = {};
    streamingContentByAgent.current = {};
    setAgentActivity({});
    setIsLoading(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    toast({
      title: "File selected",
      description: file.name,
    });
  };

  return (
  
    <CyberXLayout title="Multi-Agent Collaboration Room" breadcrumb={["AdvisorX", "Chat"]}>
      <Card className="bg-card border border-border">
        <CardHeader className="pb-2">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <CardTitle className="text-xl font-semibold">Multi-Agent Collaboration Room</CardTitle>
              <p className="text-sm text-muted-foreground">
                Select one or more active advisors and agents to join the conversation.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start lg:self-center">
              <Button
                variant="outline"
                onClick={handleResetToInitial}
                className="border-border hover:bg-muted hover:border-primary/30 flex items-center gap-2"
              >
                <Plus className="h-4 w-4 text-foreground" />
                <span className="text-sm font-medium">New Chat</span>
              </Button>
              <Button
                variant="outline"
                onClick={() => setIsPastChatsOpen(true)}
                className="border-border hover:bg-muted hover:border-primary/30 flex items-center gap-2"
              >
                <History className="h-4 w-4 text-foreground" />
                <span className="text-sm font-medium">Chats History</span>
              </Button>
            </div>
          </div>
        </CardHeader>
      <CardContent className="pt-3">
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-[210px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)]">
          {/* Left column: Groups button + Agent Activity */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Button
                variant="outline"
                onClick={() => setIsProjectsOpen(true)}
                className="border-border hover:bg-muted hover:border-primary/30 flex flex-row items-center justify-start gap-2 w-full text-left"
              >
                <History className="h-4 w-4 text-foreground" />
                <span className="text-sm font-medium whitespace-normal break-words">
                  Projects
                </span>
              </Button>
              <Button
                variant="outline"
                onClick={() => setIsGroupsOpen(true)}
                className="border-border hover:bg-muted hover:border-primary/30 flex flex-row items-center justify-start gap-2 w-full text-left"
              >
                <Users className="h-4 w-4 text-foreground" />
                <span className="text-sm font-medium whitespace-normal break-words">
                  Team Chats
                </span>
              </Button>
            </div>

            {/* Live Agent Activity Panel */}
<Card className="bg-background border border-border h-fit">
  <CardHeader className="pb-2">
    <CardTitle className="text-base font-medium">Active Agents</CardTitle>
    <p className="max-w-[13rem] text-xs leading-relaxed text-muted-foreground break-words">
      Choose virtual advisors and agents.
    </p>
  </CardHeader>

  <CardContent className="space-y-2">
    <Accordion type="single" collapsible className="space-y-2">
      {advisors.map((advisor) => {
        const state = agentActivity[advisor.id] || "idle";
        const systemRole = ADVISOR_ID_TO_SYSTEM_ROLE[advisor.id];
        const usersUnderRole = systemRole
          ? profiles.filter((p) => p.system_role === systemRole)
          : [];

        return (
          <AccordionItem
            key={advisor.id}
            value={advisor.id}
            className="border border-border rounded-lg bg-card"
          >
            <AccordionTrigger className="px-3 py-2 text-sm hover:no-underline">
              <div className="flex items-center w-full gap-3">
                {/* Avatar circle */}
                {(() => {
                  const av = ADVISOR_AVATAR_CONFIG[advisor.id];
                  return av ? (
                    <div
                      className="shrink-0 h-8 w-8 rounded-full border border-border/80 overflow-hidden"
                      style={{ boxShadow: `0 0 10px ${av.glowColor}55` }}
                    >
                      <img src={av.avatarUrl} alt={advisor.role} className="h-full w-full object-cover" />
                    </div>
                  ) : null;
                })()}
                <div className="flex flex-col text-left flex-1 min-w-0 overflow-hidden">
                  <span className="font-medium text-foreground text-[11px] leading-tight break-words">
                    {advisor.role}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] shrink-0">
                  {state === "idle" && <span className="h-2 w-2 rounded-full bg-accent shrink-0" />}
                  {state === "thinking" && (
                    <Loader2 className="h-3 w-3 animate-spin text-primary" />
                  )}
                  {state === "done" && <span className="h-2 w-2 rounded-full bg-primary shrink-0" />}
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent className="px-3 pb-3">
              {usersUnderRole.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No agents configured for this advisor role yet.
                </p>
              ) : (
                <div className="space-y-1">
                  {usersUnderRole.map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center space-x-2 py-0.5"
                    >
                      <Checkbox
                        id={`advisor-user-${advisor.id}-${user.id}`}
                        className="rounded-none"
                        checked={selectedUserIds.has(user.id)}
                        onCheckedChange={() => handleUserCheck(user.id)}
                      />
                      <Label
                        htmlFor={`advisor-user-${advisor.id}-${user.id}`}
                        className="text-sm font-normal cursor-pointer text-muted-foreground"
                      >
                        {user.full_name || "Unknown"}
                      </Label>
                    </div>
                  ))}
                </div>
              )}
            </AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  </CardContent>
</Card>
</div>
<div className="flex min-w-0 flex-col">
          {/* Conversation Panel */}
          <Card className="bg-background border border-border flex min-h-[66vh] flex-1 flex-col">
            <CardHeader className="pb-2 space-y-1">
              <CardTitle className="text-base font-medium">Conversation</CardTitle>
              {(activeProject || activeGroup || selectedUsersForSend.length > 0) && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-foreground">Context</span>
                    <span className="text-muted-foreground">·</span>
                    {activeProject && (
                      <>
                        <span>Projects</span>
                        <span className="text-muted-foreground">→</span>
                        <span className="text-primary font-medium">{activeProject.name}</span>
                      </>
                    )}
                    {activeGroup && (
                      <>
                        {!activeProject && (
                          <>
                            <span>Team Chats</span>
                            <span className="text-muted-foreground">→</span>
                          </>
                        )}
                        {activeProject && <span className="text-muted-foreground">→</span>}
                        <span className="text-primary font-medium">{activeGroup.name}</span>
                      </>
                    )}
                    {selectedUsersForSend.length > 0 && (
                      <>
                        <span className="text-muted-foreground">→</span>
                        <span className="text-muted-foreground">
                          {selectedUsersForSend.length === 1 ? "1 agent" : `${selectedUsersForSend.length} agents`}
                        </span>
                      </>
                    )}
                  </p>

                  {selectedUsersForSend.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        Agents in chat
                      </span>
                      <span className="text-muted-foreground">·</span>
                      {selectedUsersForSend.map((u) => (
                        <Badge key={u.id} variant="outline" className="text-xs">
                          {u.full_name || "Unknown"}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-4 flex-1 flex flex-col">
              {/* Chat Log */}
              <div className="flex-1 min-h-[360px] max-h-[68vh] overflow-y-auto space-y-3 pr-1">
                {/* AdvisorX-style empty state — shown when no real messages yet */}
                {!messages.some(m => m.type === "user" || m.type === "advisor") ? (
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-5 px-4 text-center">
                    <div className="max-w-md rounded-xl border border-border/60 bg-secondary/40 px-8 py-6">
                      {/* Three advisor avatar circles */}
                      <div className="flex items-center justify-center gap-2 mb-3">
                        {Object.entries(ADVISOR_AVATAR_CONFIG).map(([id, av]) => (
                          <div
                            key={id}
                            className="h-9 w-9 rounded-full border border-border/80 overflow-hidden shrink-0"
                            style={{ boxShadow: `0 0 12px ${av.glowColor}55` }}
                          >
                            <img src={av.avatarUrl} alt={id} className="h-full w-full object-cover" />
                          </div>
                        ))}
                      </div>
                      <p className="text-sm font-semibold text-foreground break-words">Multi-Agent Collaboration Room</p>
                      <p className="mt-1 max-w-[28rem] text-xs leading-relaxed text-muted-foreground break-words">
                        Select agents on the left, then ask a security question. Your vCISO, vSOC Manager, and vCyberSec Auditor will each respond.
                      </p>
                    </div>
                    {/* Suggestion chips */}
                    <div className="flex flex-wrap justify-center gap-2">
                      {SUGGESTION_QUESTIONS.map((q) => (
                        <button
                          key={q}
                          onClick={() => setInputValue(q)}
                          className="rounded-full border border-border/60 bg-secondary/60 px-4 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary/60 hover:text-foreground hover:bg-secondary/80 transition-all max-w-xs truncate shadow-sm"
                          style={{lineHeight: '1.2', minHeight: '2rem'}}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.type === "user" ? "justify-end" : "justify-start"}`}
                    >
                    <div className="max-w-[85%] space-y-1">
                      <div
                        className={`rounded-lg px-4 py-3 ${
                          message.type === "user"
                            ? "bg-primary text-primary-foreground"
                            : message.type === "advisor"
                            ? "bg-muted border border-border"
                            : "bg-info/20 text-info-foreground border border-info/30"
                        }`}
                      >
                      {message.type === "advisor" && (
                        <div className="text-xs font-semibold text-primary mb-1">
                          {message.advisorName} ({message.advisorRole})
                        </div>
                      )}
                      {message.type === "advisor" ? (
                        <MarkdownContent content={message.content} />
                      ) : (
                        <p className="text-sm leading-relaxed">{message.content}</p>
                      )}
                      </div>
                      {/* TTS + Copy actions for advisor messages */}
                      {message.type === "advisor" && message.content && (
                        <div className="flex items-center gap-3 mt-1 px-1">
                          <button
                            onClick={() => {
                              if (speakingId === message.id) {
                                stopTTS();
                              } else {
                                speakTTS(message.content, message.id);
                              }
                            }}
                            disabled={isLoadingAudio && speakingId !== message.id}
                            className={`flex items-center gap-1 text-xs transition-colors ${
                              speakingId === message.id
                                ? 'text-primary hover:text-primary/80'
                                : 'text-muted-foreground hover:text-foreground'
                            } disabled:opacity-50`}
                          >
                            {isLoadingAudio && speakingId === message.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : speakingId === message.id ? (
                              <VolumeX className="h-3 w-3" />
                            ) : (
                              <Volume2 className="h-3 w-3" />
                            )}
                            {speakingId === message.id ? 'Stop' : 'Listen'}
                          </button>
                          <button
                            onClick={() => handleCopy(message.content)}
                            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                          >
                            <Copy className="h-3 w-3" />
                            Copy
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  ))
                )}
                {isLoading && (
                  <div className="flex justify-start">
                    <div className="bg-muted rounded-lg px-4 py-3 border border-border">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <div className="flex gap-1">
                          <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                          <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                          <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                        </div>
                        Advisors thinking...
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Chat Input */}
              <div className="flex gap-2 items-center">
                <Input
                  placeholder={isListening ? 'Listening...' : 'Ask the advisor panel…'}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={handleKeyPress}
                  disabled={isLoading || !canSend}
                  className={`flex-1 bg-background border-border ${
                    isListening ? 'ring-2 ring-red-400/30' : ''
                  }`}
                />

                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileChange}
                />

                {/* Mic Button (right of input) */}
                {isVoiceSupported && (
                  <Button
                    variant="outline"
                    size="icon"
                    className={`shrink-0 h-9 w-9 transition-all ${
                      isListening
                        ? 'bg-red-500 hover:bg-red-600 border-red-500 text-white ring-2 ring-red-400/50 ring-offset-1 ring-offset-background animate-pulse'
                        : isSTTProcessing
                        ? 'bg-amber-500 hover:bg-amber-600 border-amber-500 text-white'
                        : 'border-border hover:bg-muted'
                    }`}
                    onClick={() => {
                      if (isListening) {
                        stopListening();
                      } else {
                        startListening();
                      }
                    }}
                    disabled={isLoading || isSTTProcessing}
                    title={isListening ? 'Stop recording' : isSTTProcessing ? 'Processing...' : 'Start voice input'}
                  >
                    {isSTTProcessing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isListening ? (
                      <MicOff className="h-4 w-4" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                  </Button>
                )}

                <Button
                  variant="outline"
                  size="icon"
                  className="shrink-0 h-9 w-9 border-border hover:bg-muted"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading}
                  title="Upload a file"
                >
                  <Paperclip className="h-4 w-4" />
                </Button>

                {/* Single action button: Stop when active, Send when idle */}
                {isLoading || speakingId || isListening ? (
                  <Button
                    variant="outline"
                    size="icon"
                    className="shrink-0 h-9 w-9 bg-destructive hover:bg-destructive/90 border-destructive text-white"
                    onClick={handleStopAll}
                    title="Stop all"
                  >
                    <Square className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    onClick={handleSend}
                    disabled={!inputValue.trim() || !canSend}
                    className="bg-primary hover:bg-primary/90"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                )}
              </div>

              {/* Policy Note
              <p className="text-xs text-muted-foreground">
                Policy note: in real deployment, your Tool Proxy / Policy Gateway should enforce tool calls + approvals.
              </p> */}
           </CardContent>
        </Card>

      </div> {/* ✅ closes RIGHT WRAPPER */}

    </div> {/* ✅ closes GRID */}

  </CardContent>
</Card>

      <PastChatsSidebar
        open={isPastChatsOpen}
        onOpenChange={setIsPastChatsOpen}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        selectedConversationId={selectedConversationId}
      />

      <GroupsSidebar
        open={isGroupsOpen}
        onOpenChange={setIsGroupsOpen}
        selectedGroupId={activeGroup?.id ?? null}
        onSelectGroup={handleSelectGroup}
        agents={profiles}
        activeProjectId={activeProject?.id ?? null}
        onCreateGroupClick={() => {
          setIsGroupsOpen(false);
          setIsCreateGroupOpen(true);
        }}
      />

      <CreateGroupModal
        open={isCreateGroupOpen}
        onOpenChange={setIsCreateGroupOpen}
        isSubmitting={isCreatingGroup}
        availableAgents={profiles}
        onCreate={async (payload) => {
          try {
            const group = await createGroup({
              name: payload.name,
              description: payload.description,
              selected_agent_ids: payload.selected_agent_ids,
              project_id: activeProject ? activeProject.id : null,
            });
            setActiveGroup(group);
            setIsCreateGroupOpen(false);
            // Reset conversation; first message after creating group will
            // create a grouped conversation.
            setSelectedConversationId(null);
            setConversationId(null);
            conversationIdRef.current = null;
            setMessages([
              {
                id: "welcome",
                type: "system",
                content:
                  'Welcome. Select advisors on the left, then ask a security question (e.g., "Draft an incident response plan for ransomware").',
                timestamp: new Date(),
              },
            ]);
          } catch (error) {
            console.error("Failed to create group:", error);
          }
        }}
      />

      <ProjectsSidebar
        open={isProjectsOpen}
        onOpenChange={setIsProjectsOpen}
        selectedProjectId={activeProject?.id ?? null}
        onSelectProject={(project) => {
          setActiveProject(project);
          setIsProjectsOpen(false);
          // Reset active group when switching projects; user will pick a group next.
          setActiveGroup(null);
          setSelectedConversationId(null);
          setConversationId(null);
          conversationIdRef.current = null;
          setMessages([
            {
              id: "welcome",
              type: "system",
              content:
                'Welcome. Select advisors on the left, then ask a security question (e.g., "Draft an incident response plan for ransomware").',
              timestamp: new Date(),
            },
          ]);
        }}
        onCreateProjectClick={() => {
          setIsProjectsOpen(false);
          setIsCreateProjectOpen(true);
        }}
        onSelectGroup={handleSelectGroup}
        onCreateGroupForProject={(project) => {
          setActiveProject(project);
          setIsProjectsOpen(false);
          setIsCreateGroupOpen(true);
        }}
      />

      <CreateProjectModal
        open={isCreateProjectOpen}
        onOpenChange={setIsCreateProjectOpen}
        isSubmitting={isCreatingProject}
        onCreate={async (payload) => {
          try {
            const project = await createProject({
              name: payload.name,
              description: payload.description,
            });
            setActiveProject(project);
            setIsCreateProjectOpen(false);
          } catch (error) {
            console.error("Failed to create project:", error);
          }
        }}
      />
    </CyberXLayout>
  );
}