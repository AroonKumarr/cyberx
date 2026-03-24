import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useConversations } from "@/hooks/useConversations";
import { 
  History, 
  Search, 
  Trash2, 
  MessageSquare, 
  Clock,
  X,
  Loader2,
  Plus
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";

export function PastChatsSidebar({ 
  open, 
  onOpenChange, 
  onSelectConversation,
  onNewConversation,
  selectedConversationId 
}) {
  const { conversations, isLoading, deleteConversation } = useConversations();
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const filteredConversations = conversations.filter((conv) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      conv.title?.toLowerCase().includes(query) ||
      conv.topic?.toLowerCase().includes(query) ||
      conv.id.toLowerCase().includes(query)
    );
  });

  const handleDelete = async (e, conversationId) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this conversation?")) return;
    
    setDeletingId(conversationId);
    try {
      await deleteConversation(conversationId);
    } catch (error) {
      console.error("Failed to delete conversation:", error);
    } finally {
      setDeletingId(null);
    }
  };

  const getConversationPreview = (conv) => {
    if (conv.title) return conv.title;
    if (conv.topic) return conv.topic;
    return "Untitled Conversation";
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:w-[420px] p-0 flex flex-col bg-card border-l border-border">
        <SheetHeader className="px-6 pt-6 pb-4 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <History className="h-5 w-5 text-primary" />
              </div>
              <div>
                <SheetTitle className="text-xl font-semibold text-foreground">
                  Chats History
                </SheetTitle>
                <SheetDescription className="text-sm text-muted-foreground mt-1">
                  {conversations.length} conversation{conversations.length !== 1 ? "s" : ""}
                </SheetDescription>
              </div>
            </div>
            {onNewConversation && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onNewConversation();
                  onOpenChange(false);
                }}
                className="border-border hover:bg-primary hover:text-primary-foreground hover:border-primary"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Chat
              </Button>
            )}
          </div>
        </SheetHeader>

        {/* Search Bar */}
        <div className="px-6 py-4 border-b border-border">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search conversations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-background border-border focus:bg-background"
            />
          </div>
        </div>

        {/* Conversations List */}
        <ScrollArea className="flex-1 px-6 py-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
                <MessageSquare className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground mb-1">
                {searchQuery ? "No conversations found" : "No conversations yet"}
              </p>
              <p className="text-xs text-muted-foreground">
                {searchQuery 
                  ? "Try a different search term" 
                  : "Start a new conversation to see it here"}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredConversations.map((conv) => {
                const isSelected = selectedConversationId === conv.id;
                const preview = getConversationPreview(conv);
                const timeAgo = formatDistanceToNow(new Date(conv.updated_at), { addSuffix: true });

                return (
                  <div
                    key={conv.id}
                    onClick={() => {
                      onSelectConversation(conv.id);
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
                    {/* Selected indicator */}
                    {isSelected && (
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-l-lg" />
                    )}

                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <MessageSquare className="h-4 w-4 text-primary shrink-0" />
                          <h3 className="text-sm font-semibold text-foreground truncate">
                            {preview}
                          </h3>
                        </div>
                        
                        {conv.topic && conv.topic !== preview && (
                          <p className="text-xs text-muted-foreground truncate mb-2">
                            {conv.topic}
                          </p>
                        )}

                        <div className="flex items-center gap-3 mt-2">
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            <span>{timeAgo}</span>
                          </div>
                          {conv.selected_agent_ids && conv.selected_agent_ids.length > 0 && (
                            <Badge variant="secondary" className="text-xs">
                              {conv.selected_agent_ids.length} agent{conv.selected_agent_ids.length !== 1 ? "s" : ""}
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Delete button */}
                      <Button
                        variant="ghost"
                        size="icon"
                        className={cn(
                          "h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity",
                          "hover:bg-destructive/10 hover:text-destructive",
                          deletingId === conv.id && "opacity-100"
                        )}
                        onClick={(e) => handleDelete(e, conv.id)}
                        disabled={deletingId === conv.id}
                      >
                        {deletingId === conv.id ? (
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
        <div className="px-6 py-4 border-t border-border bg-muted/30">
          <p className="text-xs text-muted-foreground text-center">
            Conversations are automatically saved
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
