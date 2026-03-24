import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export interface ChatProject {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateChatProjectInput {
  name: string;
  description?: string;
}

export function useProjects() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const {
    data: projects = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["chat-projects", user?.id],
    queryFn: async (): Promise<ChatProject[]> => {
      if (!user) return [];

      const { data, error } = await supabase
        .from("chat_projects")
        .select("*")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as ChatProject[];
    },
    enabled: !!user,
  });

  const createProjectMutation = useMutation({
    mutationFn: async (input: CreateChatProjectInput): Promise<ChatProject> => {
      if (!user) throw new Error("User not authenticated");

      const { data, error } = await supabase
        .from("chat_projects")
        .insert({
          owner_id: user.id,
          name: input.name,
          description: input.description || null,
        })
        .select()
        .single();

      if (error) throw error;
      return data as ChatProject;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-projects", user?.id] });
    },
  });

  const updateProjectMutation = useMutation({
    mutationFn: async ({
      projectId,
      name,
      description,
    }: {
      projectId: string;
      name?: string;
      description?: string;
    }): Promise<ChatProject> => {
      if (!user) throw new Error("User not authenticated");

      const patch: Record<string, unknown> = {};
      if (name !== undefined) patch.name = name;
      if (description !== undefined) patch.description = description;

      const { data, error } = await supabase
        .from("chat_projects")
        .update(patch)
        .eq("id", projectId)
        .eq("owner_id", user.id)
        .select()
        .single();

      if (error) throw error;
      return data as ChatProject;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-projects", user?.id] });
    },
  });

  const deleteProjectMutation = useMutation({
    mutationFn: async (projectId: string): Promise<void> => {
      if (!user) throw new Error("User not authenticated");

      const { error } = await supabase
        .from("chat_projects")
        .delete()
        .eq("id", projectId)
        .eq("owner_id", user.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-projects", user?.id] });
    },
  });

  return {
    projects,
    isLoading,
    error,
    createProject: createProjectMutation.mutateAsync,
    updateProject: updateProjectMutation.mutateAsync,
    deleteProject: deleteProjectMutation.mutateAsync,
    isCreating: createProjectMutation.isPending,
  };
}

