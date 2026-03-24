import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useProjects } from "@/hooks/useProjects";
import { useChatGroups } from "@/hooks/useChatGroups";
import { FolderKanban, Search, Plus, Trash2, Loader2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";

export function ProjectsSidebar({
  open,
  onOpenChange,
  selectedProjectId,
  onSelectProject,
  onCreateProjectClick,
  onSelectGroup,
  onCreateGroupForProject,
}) {
  const { projects, isLoading, deleteProject } = useProjects();
  const { groups } = useChatGroups();
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const filteredProjects = projects.filter((project) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      project.name.toLowerCase().includes(q) ||
      (project.description || "").toLowerCase().includes(q)
    );
  });

  const handleDelete = async (e, projectId) => {
    e.stopPropagation();
    if (!confirm("Delete this project and all its groups? This cannot be undone.")) return;
    setDeletingId(projectId);
    try {
      await deleteProject(projectId);
    } catch (error) {
      console.error("Failed to delete project:", error);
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
                <FolderKanban className="h-5 w-5 text-primary" />
              </div>
              <div>
                <SheetTitle className="text-xl font-semibold text-foreground">
                  Projects
                </SheetTitle>
                <SheetDescription className="text-sm text-muted-foreground mt-1">
                  {projects.length} project{projects.length !== 1 ? "s" : ""}
                </SheetDescription>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onCreateProjectClick?.()}
              className="border-border hover:bg-primary hover:text-primary-foreground hover:border-primary"
            >
              <Plus className="h-4 w-4 mr-2" />
              New Project
            </Button>
          </div>
        </SheetHeader>

        {/* Search */}
        <div className="px-6 py-4 border-b border-border">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-background border-border focus:bg-background"
            />
          </div>
        </div>

        {/* Projects list */}
        <ScrollArea className="flex-1 px-6 py-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
                <FolderKanban className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground mb-1">
                {searchQuery ? "No projects found" : "No projects yet"}
              </p>
              <p className="text-xs text-muted-foreground mb-4">
                {searchQuery
                  ? "Try a different search term"
                  : "Create a project to organize groups by theme or initiative."}
              </p>
              {!searchQuery && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onCreateProjectClick?.()}
                  className="border-border"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create your first project
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredProjects.map((project) => {
                const isSelected = selectedProjectId === project.id;
                const projectGroups = groups.filter((g) => g.project_id === project.id);
                return (
                  <div
                    key={project.id}
                    onClick={() => {
                      onSelectProject?.(project);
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
                    <div className="flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0 space-y-1">
                          <h3 className="text-sm font-semibold text-foreground truncate">
                            {project.name}
                          </h3>
                          {project.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {project.description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-7 w-7 border-border hover:bg-muted"
                            title="Create group in this project"
                            onClick={(e) => {
                              e.stopPropagation();
                              onCreateGroupForProject?.(project);
                            }}
                          >
                            <Users className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className={cn(
                              "h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity",
                              "hover:bg-destructive/10 hover:text-destructive",
                              deletingId === project.id && "opacity-100"
                            )}
                            onClick={(e) => handleDelete(e, project.id)}
                            disabled={deletingId === project.id}
                          >
                            {deletingId === project.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </div>

                      {/* Groups under this project */}
                      {projectGroups.length > 0 && (
                        <div className="mt-1 space-y-1">
                          {projectGroups.map((group) => (
                            <button
                              key={group.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                // Selecting a group from here should also set this project as active.
                                onSelectProject?.(project);
                                onSelectGroup?.(group);
                                onOpenChange(false);
                              }}
                              className={cn(
                                "w-full flex items-center justify-between rounded-md px-2 py-1.5 text-xs text-left",
                                "bg-muted/40 hover:bg-muted transition-colors"
                              )}
                            >
                              <span className="truncate">{group.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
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
            Projects group related chat groups under a single label.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}

