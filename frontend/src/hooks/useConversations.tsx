import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export interface Conversation {
  id: string;
  user_id: string;
  group_id?: string | null;
  title: string | null;
  topic: string | null;
  selected_agent_ids: string[] | null;
  created_at: string;
  updated_at: string;
}

export interface ConversationMessage {
  id: string;
  conversation_id: string;
  sender: string;
  role: string | null;
  content: string;
  sort_order: number;
  created_at: string;
}

export interface CreateConversationInput {
  title?: string;
  topic?: string;
  selected_agent_ids?: string[];
  group_id?: string | null;
}

export function useConversations() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Fetch all conversations for the current user
  const {
    data: conversations = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["conversations", user?.id],
    queryFn: async (): Promise<Conversation[]> => {
      if (!user) return [];

      const { data, error } = await supabase
        .from("conversations")
        .select("*")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as Conversation[];
    },
    enabled: !!user,
  });

  // Fetch messages for a specific conversation
  const useConversationMessages = (conversationId: string | null) => {
    return useQuery({
      queryKey: ["conversation-messages", conversationId],
      queryFn: async (): Promise<ConversationMessage[]> => {
        if (!conversationId || !user) return [];

        console.log(`[DEBUG] Loading messages for conversation: ${conversationId}, user: ${user.id}`);
        
        const { data, error } = await supabase
          .from("conversation_messages")
          .select("*")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: true });

        if (error) {
          console.error(`[ERROR] Failed to load messages:`, error);
          console.error(`[ERROR] Error code:`, error.code);
          console.error(`[ERROR] Error message:`, error.message);
          throw error;
        }
        
        console.log(`[DEBUG] Loaded ${data?.length || 0} messages for conversation ${conversationId}`);
        return (data ?? []) as ConversationMessage[];
      },
      enabled: !!conversationId && !!user,
    });
  };

  // Create a new conversation
  const createConversationMutation = useMutation({
    mutationFn: async (input: CreateConversationInput): Promise<Conversation> => {
      if (!user) throw new Error("User not authenticated");

      const { data, error } = await supabase
        .from("conversations")
        .insert({
          user_id: user.id,
          group_id: input.group_id ?? null,
          title: input.title || null,
          topic: input.topic || null,
          selected_agent_ids: input.selected_agent_ids || null,
        })
        .select()
        .single();

      if (error) throw error;
      return data as Conversation;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversations", user?.id] });
    },
  });

  // Fetch the most recent conversation for a given group (for Group Chat)
  const getLatestConversationForGroup = async (groupId: string): Promise<Conversation | null> => {
    if (!user) return null;

    const { data, error } = await supabase
      .from("conversations")
      .select("*")
      .eq("user_id", user.id)
      .eq("group_id", groupId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("[ERROR] getLatestConversationForGroup failed:", error);
      return null;
    }

    return (data as Conversation) ?? null;
  };

  // Add a message to a conversation
  const addMessageMutation = useMutation({
    mutationFn: async ({
      conversationId,
      sender,
      role,
      content,
      sortOrder,
    }: {
      conversationId: string;
      sender: string;
      role?: string | null;
      content: string;
      sortOrder?: number;
    }): Promise<ConversationMessage> => {
      if (!user) {
        console.error("[ERROR] addMessage: User not authenticated");
        throw new Error("User not authenticated");
      }

      console.log(`[DEBUG] addMessage: user.id=${user.id}, conversationId=${conversationId}, sender=${sender}, role=${role}, contentLength=${content.length}, sortOrder=${sortOrder}`);

      // First verify the conversation exists and belongs to the user
      // Use .maybeSingle() instead of .single() to avoid PGRST116 error when no rows found
      const { data: convCheck, error: convError } = await supabase
        .from("conversations")
        .select("id, user_id")
        .eq("id", conversationId)
        .maybeSingle();

      if (convError) {
        console.error(`[ERROR] Conversation check failed:`, convError);
        console.error(`[ERROR] Error code:`, convError.code);
        console.error(`[ERROR] Error message:`, convError.message);
        throw new Error(`Failed to verify conversation: ${convError.message}`);
      }

      if (!convCheck) {
        console.error(`[ERROR] Conversation not found: ${conversationId}`);
        throw new Error(`Conversation ${conversationId} not found`);
      }

      if (convCheck.user_id !== user.id) {
        console.error(`[ERROR] Conversation belongs to different user. Conversation userId: ${convCheck.user_id}, Current userId: ${user.id}`);
        throw new Error(`Access denied: Conversation belongs to different user`);
      }

      console.log(`[DEBUG] Conversation verified: convId=${convCheck.id}, userId=${convCheck.user_id}`);

      const { data, error } = await supabase
        .from("conversation_messages")
        .insert({
          conversation_id: conversationId,
          sender,
          role: role || null,
          content,
          sort_order: sortOrder ?? 0,
        })
        .select()
        .single();

      if (error) {
        console.error(`[ERROR] Supabase insert error:`, error);
        console.error(`[ERROR] Error code:`, error.code);
        console.error(`[ERROR] Error message:`, error.message);
        console.error(`[ERROR] Error details:`, error.details);
        console.error(`[ERROR] Error hint:`, error.hint);
        throw error;
      }

      console.log(`[DEBUG] Message inserted successfully:`, data?.id);
      return data as ConversationMessage;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["conversation-messages", variables.conversationId],
      });
      queryClient.invalidateQueries({ queryKey: ["conversations", user?.id] });
    },
  });

  // Update conversation title
  const updateConversationTitleMutation = useMutation({
    mutationFn: async ({
      conversationId,
      title,
    }: {
      conversationId: string;
      title: string;
    }): Promise<Conversation> => {
      if (!user) throw new Error("User not authenticated");

      const { data, error } = await supabase
        .from("conversations")
        .update({ title })
        .eq("id", conversationId)
        .eq("user_id", user.id)
        .select()
        .single();

      if (error) throw error;
      return data as Conversation;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversations", user?.id] });
    },
  });

  // Delete a conversation
  const deleteConversationMutation = useMutation({
    mutationFn: async (conversationId: string): Promise<void> => {
      if (!user) throw new Error("User not authenticated");

      const { error } = await supabase
        .from("conversations")
        .delete()
        .eq("id", conversationId)
        .eq("user_id", user.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversations", user?.id] });
    },
  });

  return {
    conversations,
    isLoading,
    error,
    useConversationMessages,
    createConversation: createConversationMutation.mutateAsync,
    getLatestConversationForGroup,
    addMessage: addMessageMutation.mutateAsync,
    updateConversationTitle: updateConversationTitleMutation.mutateAsync,
    deleteConversation: deleteConversationMutation.mutateAsync,
    isCreatingConversation: createConversationMutation.isPending,
    isAddingMessage: addMessageMutation.isPending,
  };
}
