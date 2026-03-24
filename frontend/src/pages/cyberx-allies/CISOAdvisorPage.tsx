import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Shield, Volume2, VolumeX, Copy, Send, Paperclip, Square, X, FileText, Mic, MicOff, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { MarkdownContent } from "@/components/custom/MarkdownContent";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import { useTextToSpeech } from "@/hooks/useTextToSpeech";
import {CyberXLayout} from "@/components/cyberx-allies/CyberXLayout";
import { useAuth } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
interface ChatMessage {
  id: string;
  role: "user" | "advisor";
  content: string;
  timestamp: Date;
  isError?: boolean;
  isStreaming?: boolean;
}

interface UploadedFile {
  name: string;
  status: "uploading" | "success" | "error";
  documentId?: string;
}

function getPossessive(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return "";
  const last = trimmed.slice(-1).toLowerCase();
  return last === "s" ? `${trimmed}’` : `${trimmed}’s`;
}

export function CISOAdvisorPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [uploadedFile, setUploadedFile] = useState<UploadedFile | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const { toast } = useToast();

  const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || `http://${window.location.hostname}:8000`;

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

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async () => {
    if (!inputValue.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: inputValue.trim(),
      timestamp: new Date(),
    };

    const advisorMessageId = crypto.randomUUID();

    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setIsLoading(true);

    // Create abort controller for cancellation
    abortControllerRef.current = new AbortController();

    // Add empty advisor message for streaming
    setMessages((prev) => [
      ...prev,
      {
        id: advisorMessageId,
        role: "advisor",
        content: "",
        timestamp: new Date(),
        isStreaming: true,
      },
    ]);

    try {
      // Use streaming endpoint
      const response = await fetch(`${BACKEND_URL}/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: userMessage.content,
          document_id: uploadedFile?.documentId || null,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        throw new Error("Backend connection failed");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error("No response body");
      }

      let accumulatedContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.content) {
                accumulatedContent += data.content;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === advisorMessageId
                      ? { ...m, content: accumulatedContent }
                      : m
                  )
                );
              }
              
              if (data.done) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === advisorMessageId
                      ? { ...m, isStreaming: false }
                      : m
                  )
                );
              }
              
              if (data.error) {
                throw new Error(data.error);
              }
            } catch (parseError) {
              // Ignore JSON parse errors for incomplete chunks
            }
          }
        }
      }

      setIsOnline(true);
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        // User cancelled, update the message
        setMessages((prev) =>
          prev.map((m) =>
            m.id === advisorMessageId
              ? { ...m, content: m.content + "\n\n*[Response cancelled]*", isStreaming: false }
              : m
          )
        );
      } else {
        // Handle backend connection error gracefully
        setMessages((prev) =>
          prev.map((m) =>
            m.id === advisorMessageId
              ? {
                  ...m,
                  content: "I encountered an error. Please verify the backend is running on port 8000 and try again.",
                  isError: true,
                  isStreaming: false,
                }
              : m
          )
        );
        setIsOnline(false);
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleStopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = ['application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
    const allowedExtensions = ['.pdf', '.txt', '.xlsx'];
    const fileExtension = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
    
    if (!allowedExtensions.includes(fileExtension)) {
      toast({
        variant: "destructive",
        title: "Invalid file type",
        description: "Only PDF, TXT, and XLSX files are supported.",
      });
      return;
    }

    setUploadedFile({ name: file.name, status: "uploading" });

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${BACKEND_URL}/rag/upload`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Upload failed");
      }

      const data = await response.json();
      
      setUploadedFile({ 
        name: file.name, 
        status: "success",
        documentId: data.document_id 
      });
      
      toast({
        title: "File uploaded",
        description: `${file.name} uploaded successfully. You can now ask questions about it.`,
      });
      setIsOnline(true);
    } catch (error) {
      setUploadedFile({ name: file.name, status: "error" });
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: "Could not upload file. Please ensure the backend is running.",
      });
      setIsOnline(false);
    }

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveFile = () => {
    setUploadedFile(null);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleCopy = async (content: string) => {
    await navigator.clipboard.writeText(content);
    toast({
      title: "Copied",
      description: "Message copied to clipboard",
    });
  };

  const handleListen = (content: string, messageId: string) => {
    speakTTS(content, messageId);
  };

  const handleStopAll = () => {
    if (isListening) stopListening();
    if (isLoading) handleStopStreaming();
    stopTTS();
  };

  const suggestedPrompts = [
    "How should I respond to an active ransomware incident?",
    "Explain NIST CSF 2.0 framework requirements",
    "Generate a risk assessment report template",
    "What are the key SOC 2 Type II controls?",
  ];

  const { data: profile } = useQuery({
    queryKey: ["profile-header", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, system_role")
        .eq("id", user.id)
        .maybeSingle();
      if (error) return null;
      const row = (data as { full_name: string | null; system_role: string | null } | null) ?? null;
      const fullName =
        typeof row?.full_name === "string" && row.full_name.trim().length > 0
          ? row.full_name.trim()
          : null;
      const systemRole =
        typeof row?.system_role === "string" && row.system_role.trim().length > 0
          ? row.system_role.trim()
          : null;
      return { fullName, systemRole };
    },
    staleTime: 5 * 60 * 1000,
  });

  const rawName =
    (user?.user_metadata?.full_name as string | undefined) ??
    (user?.user_metadata?.display_name as string | undefined) ??
    profile?.fullName ??
    "";

  const advisorRole =
    (profile?.systemRole ??
      (((user?.user_metadata?.system_role as string | undefined) || "").trim() || null)) ||
    "Advisor";

  const advisorTitle = `${getPossessive(rawName) || "Your"} CyberX Advisor`;

  return (
    <CyberXLayout title={`${advisorTitle} — ${advisorRole}`} breadcrumb={["AdvisorX", advisorRole]}>
    <div className="flex flex-col h-[600px] rounded-xl overflow-hidden border border-border bg-card">
      {/* Header */}
      <div 
        className="px-6 py-4 flex items-center justify-between"
        style={{
          background: "linear-gradient(135deg, hsl(252 65% 50%) 0%, hsl(217 91% 60%) 100%)",
        }}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">AlgilityX CISOs Advisor</h2>
            <p className="text-sm text-white/80">AI-Powered Cybersecurity Co-Pilot</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div 
            className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-green-400' : 'bg-red-400'}`}
            style={{ boxShadow: isOnline ? '0 0 8px hsl(142 76% 45% / 0.6)' : undefined }}
          />
          <span className="text-sm text-white/90">{isOnline ? "Online" : "Offline"}</span>
        </div>
      </div>

      {/* Chat Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-muted/30">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <Shield className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <p className="text-muted-foreground mb-4">
              Ask me anything about cybersecurity, incident response, compliance, or risk management.
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {suggestedPrompts.map((prompt, index) => (
                <button
                  key={index}
                  onClick={() => setInputValue(prompt)}
                  className="px-3 py-1.5 text-xs rounded-full bg-secondary hover:bg-secondary/80 text-secondary-foreground transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {message.role === "user" ? (
              <div 
                className="max-w-[70%] px-4 py-3 rounded-2xl text-white"
                style={{
                  background: "linear-gradient(135deg, hsl(252 65% 50%) 0%, hsl(252 65% 45%) 100%)",
                }}
              >
                <p className="text-sm">{message.content}</p>
              </div>
            ) : (
              <div className="max-w-[80%] space-y-2">
                <div className="bg-card border border-border rounded-2xl px-4 py-3">
                  {message.content ? (
                    <div className={message.isError ? 'text-muted-foreground' : 'text-foreground'}>
                      <MarkdownContent content={message.content} />
                      {message.isStreaming && (
                        <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-1" />
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: "0ms" }} />
                      <div className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: "150ms" }} />
                      <div className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: "300ms" }} />
                    </div>
                  )}
                </div>
                {!message.isStreaming && message.content && (
                  <div className="flex items-center gap-3 px-2">
                    <button
                      onClick={() => {
                        if (speakingId === message.id) {
                          stopTTS();
                        } else {
                          handleListen(message.content, message.id);
                        }
                      }}
                      disabled={isLoadingAudio && speakingId !== message.id}
                      className={`flex items-center gap-1.5 text-xs transition-colors ${
                        speakingId === message.id
                          ? 'text-primary hover:text-primary/80'
                          : 'text-accent hover:text-accent/80'
                      } disabled:opacity-50`}
                    >
                      {isLoadingAudio && speakingId === message.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : speakingId === message.id ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                      {speakingId === message.id ? 'Stop' : 'Listen'}
                    </button>
                    <button
                      onClick={() => handleCopy(message.content)}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-3 bg-card border-t border-border">
        {/* File indicator */}
        {uploadedFile && (
          <div className="flex items-center gap-2 mb-2 px-2">
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs ${
              uploadedFile.status === "uploading" 
                ? "bg-muted text-muted-foreground" 
                : uploadedFile.status === "success"
                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
            }`}>
              <FileText className="h-3.5 w-3.5" />
              <span className="max-w-[200px] truncate">{uploadedFile.name}</span>
              {uploadedFile.status === "uploading" && (
                <span className="animate-pulse">Uploading...</span>
              )}
              {uploadedFile.status === "success" && (
                <button
                  onClick={handleRemoveFile}
                  className="ml-1 hover:text-red-600 transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
        
        <div className="flex items-center gap-2">
          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.xlsx"
            onChange={handleFileUpload}
            className="hidden"
          />

          <div className="flex-1 relative">
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder={isListening ? 'Listening...' : 'Type your question here...'}
              className={`pr-4 bg-muted border-none rounded-full h-10 text-sm placeholder:text-muted-foreground ${
                isListening ? 'ring-2 ring-red-400/30' : ''
              }`}
              disabled={isLoading}
            />
          </div>

          {/* Mic Button — before clip */}
          {isVoiceSupported && (
            <Button
              variant="ghost"
              size="icon"
              className={`shrink-0 h-10 w-10 rounded-full transition-all ${
                isListening
                  ? 'bg-red-500 hover:bg-red-600 ring-2 ring-red-400/50 ring-offset-2 ring-offset-background animate-pulse'
                  : isSTTProcessing
                  ? 'bg-amber-500 hover:bg-amber-600'
                  : 'bg-secondary hover:bg-secondary/80'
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
                <Loader2 className="h-4 w-4 text-white animate-spin" />
              ) : isListening ? (
                <MicOff className="h-4 w-4 text-white" />
              ) : (
                <Mic className="h-4 w-4 text-secondary-foreground" />
              )}
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 h-10 w-10 rounded-full bg-secondary hover:bg-secondary/80"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadedFile?.status === "uploading"}
            title="Upload document (PDF, TXT, XLSX)"
          >
            <Paperclip className="h-4 w-4 text-secondary-foreground" />
          </Button>

          {/* Single action: Stop when playing/typing/recording, else Send */}
          {isLoading || speakingId || isListening ? (
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 h-10 w-10 rounded-full bg-destructive hover:bg-destructive/90 text-white"
              onClick={handleStopAll}
              title="Stop (generation, speech, recording)"
            >
              <Square className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              onClick={handleSendMessage}
              disabled={!inputValue.trim()}
              size="icon"
              className="shrink-0 h-10 w-10 rounded-full bg-accent hover:bg-accent/90 text-accent-foreground"
            >
              <Send className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
    </CyberXLayout>
  );
}