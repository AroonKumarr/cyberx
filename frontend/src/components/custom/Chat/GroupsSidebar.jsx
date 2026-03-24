import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useChatGroups } from "@/hooks/useChatGroups";
import { History, Search, Users, Plus, Trash2, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";

export function GroupsSidebar({
  open,
  onOpenChange,
  selectedGroupId,
  onSelectGroup,
  onCreateGroupClick,
  agents = [], // profiles from MultiAgentChat
}) {
  const { groups, isLoading, deleteGroup } = useChatGroups();
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  // Groups sidebar is for standalone/global groups (no project attached)
  const filteredGroups = groups.filter((group) => {
    if (group.project_id) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      group.name.toLowerCase().includes(q) ||
      (group.description || "").toLowerCase().includes(q)
    );
  });

  const handleDelete = async (e, groupId) => {
    e.stopPropagation();
    if (!confirm("Delete this group and its conversations? This cannot be undone.")) return;
    setDeletingId(groupId);
    try {
      await deleteGroup(groupId);
    } catch (error) {
      console.error("Failed to delete group:", error);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="w-full sm:w-[380px] p-0 flex flex-col bg-card border-r border-border"
      >
        <SheetHeader className="px-6 pt-6 pb-4 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Users className="h-5 w-5 text-primary" />
              </div>
              <div>
                <SheetTitle className="text-xl font-semibold text-foreground">
                  Groups
                </SheetTitle>
                <SheetDescription className="text-sm text-muted-foreground mt-1">
                  {groups.length} group{groups.length !== 1 ? "s" : ""}
                </SheetDescription>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onCreateGroupClick?.()}
              className="border-border hover:bg-primary hover:text-primary-foreground hover:border-primary"
            >
              <Plus className="h-4 w-4 mr-2" />
              New Group
            </Button>
          </div>
        </SheetHeader>

        {/* Search */}
        <div className="px-6 py-4 border-b border-border">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search groups..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-background border-border focus:bg-background"
            />
          </div>
        </div>

        {/* Groups list */}
        <ScrollArea className="flex-1 px-6 py-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
                <Users className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground mb-1">
                {searchQuery ? "No groups found" : "No groups yet"}
              </p>
              <p className="text-xs text-muted-foreground mb-4">
                {searchQuery
                  ? "Try a different search term"
                  : "Create a group to organize your multi-agent chats."}
              </p>
              {!searchQuery && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onCreateGroupClick?.()}
                  className="border-border"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create your first group
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredGroups.map((group) => {
                const isSelected = selectedGroupId === group.id;
                return (
                  <div
                    key={group.id}
                    onClick={() => {
                      onSelectGroup?.(group);
                      onOpenChange(false);
                    }}
                    className={cn(
                      "group relative p-4 rounded-lg border cursor-pointer transition-all duration-200",
                      "hover:bg-muted/50 hover:border-primary/30",
                      isSelected
                        ? "bg-primary/10 border-primary/50 shadow-sm"
                        : "bg-background border-border"
                    )}
                  >
                    {isSelected && (
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-l-lg" />
                    )}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <History className="h-4 w-4 text-primary shrink-0" />
                          <h3 className="text-sm font-semibold text-foreground truncate">
                            {group.name}
                          </h3>
                        </div>
                        {group.description && (
                          <p className="text-xs text-muted-foreground line-clamp-2">
                            {group.description}
                          </p>
                        )}
                        {group.selected_agent_ids && group.selected_agent_ids.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {group.selected_agent_ids.slice(0, 3).map((agentId) => {
                              const agent = agents.find((a) => a.id === agentId);
                              const label =
                                agent?.full_name ||
                                agent?.system_role ||
                                agentId;
                              return (
                                <Badge key={agentId} variant="secondary" className="text-[10px]">
                                  {label}
                                </Badge>
                              );
                            })}
                            {group.selected_agent_ids.length > 3 && (
                              <span className="text-[10px] text-muted-foreground">
                                +{group.selected_agent_ids.length - 3} more
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className={cn(
                          "h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity",
                          "hover:bg-destructive/10 hover:text-destructive",
                          deletingId === group.id && "opacity-100"
                        )}
                        onClick={(e) => handleDelete(e, group.id)}
                        disabled={deletingId === group.id}
                      >
                        {deletingId === group.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border bg-muted/30">
          <p className="text-xs text-muted-foreground text-center">
            Groups organize your ongoing multi-agent conversations.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}

