import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export interface ChatGroup {
  id: string;
  owner_id: string;
  project_id?: string | null;
  name: string;
  description: string | null;
  selected_agent_ids: string[] | null;
  created_at: string;
  updated_at: string;
}

export interface CreateChatGroupInput {
  name: string;
  description?: string;
  selected_agent_ids?: string[];
  project_id?: string | null;
}

export function useChatGroups() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Fetch groups for current user (owner)
  const {
    data: groups = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["chat-groups", user?.id],
    queryFn: async (): Promise<ChatGroup[]> => {
      if (!user) return [];

      const { data, error } = await supabase
        .from("chat_groups")
        .select("*")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as ChatGroup[];
    },
    enabled: !!user,
  });

  const createGroupMutation = useMutation({
    mutationFn: async (input: CreateChatGroupInput): Promise<ChatGroup> => {
      if (!user) throw new Error("User not authenticated");

      const { data, error } = await supabase
        .from("chat_groups")
        .insert({
          owner_id: user.id,
          name: input.name,
          description: input.description || null,
          selected_agent_ids: input.selected_agent_ids || null,
          project_id: input.project_id ?? null,
        })
        .select()
        .single();

      if (error) throw error;
      return data as ChatGroup;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-groups", user?.id] });
    },
  });

  const updateGroupMutation = useMutation({
    mutationFn: async ({
      groupId,
      name,
      description,
    }: {
      groupId: string;
      name?: string;
      description?: string;
    }): Promise<ChatGroup> => {
      if (!user) throw new Error("User not authenticated");

      const patch: Record<string, unknown> = {};
      if (name !== undefined) patch.name = name;
      if (description !== undefined) patch.description = description;

      const { data, error } = await supabase
        .from("chat_groups")
        .update(patch)
        .eq("id", groupId)
        .eq("owner_id", user.id)
        .select()
        .single();

      if (error) throw error;
      return data as ChatGroup;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-groups", user?.id] });
    },
  });

  const deleteGroupMutation = useMutation({
    mutationFn: async (groupId: string): Promise<void> => {
      if (!user) throw new Error("User not authenticated");

      const { error } = await supabase
        .from("chat_groups")
        .delete()
        .eq("id", groupId)
        .eq("owner_id", user.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-groups", user?.id] });
    },
  });

  return {
    groups,
    isLoading,
    error,
    createGroup: createGroupMutation.mutateAsync,
    updateGroup: updateGroupMutation.mutateAsync,
    deleteGroup: deleteGroupMutation.mutateAsync,
    isCreating: createGroupMutation.isPending,
  };
}

