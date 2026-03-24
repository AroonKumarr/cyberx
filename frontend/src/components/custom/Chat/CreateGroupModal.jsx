import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";

export function CreateGroupModal({
  open,
  onOpenChange,
  onCreate,
  isSubmitting,
  availableAgents = [], // expects objects with id, full_name, system_role
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedAgentIds, setSelectedAgentIds] = useState(new Set());

  useEffect(() => {
    if (!open) {
      setName("");
      setDescription("");
      setSelectedAgentIds(new Set());
    }
  }, [open]);

  const toggleAgent = (agentId) => {
    setSelectedAgentIds((prev) => {
      const next = new Set(prev);
      if (next.has(agentId)) next.delete(agentId);
      else next.add(agentId);
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || isSubmitting) return;

    await onCreate({
      name: name.trim(),
      description: description.trim() || undefined,
      selected_agent_ids: Array.from(selectedAgentIds),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Constrain overall modal height and make the whole modal scroll if needed */}
      <DialogContent className="sm:max-w-lg bg-card border border-border max-h-[85vh] overflow-y-auto shadow-xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-foreground">
              Create Group
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Name your group, optionally describe it, and choose which agents (users) belong to this group.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground" htmlFor="group-name">
              Group name
            </label>
            <Input
              id="group-name"
              placeholder="e.g. vCISO + vSOC - Incident Response"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="bg-background border-border"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground" htmlFor="group-description">
              Description (optional)
            </label>
            <Textarea
              id="group-description"
              placeholder="Short note about the purpose of this group"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="bg-background border-border min-h-[80px]"
            />
          </div>

          {/* Agent selection grouped by advisor role */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Agents for this group</p>
            <p className="text-xs text-muted-foreground">
              Select which users/agents are considered part of this group, grouped by virtual advisor role. You can still choose different advisors when chatting.
            </p>
            {/* Fixed-height, clearly scrollable list of grouped agents */}
            <ScrollArea className="h-48 border border-border rounded-md bg-background mt-2">
              <div className="p-1">
                {availableAgents.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-muted-foreground">
                    No agents available yet. You can still create the group and attach agents later.
                  </p>
                ) : (
                  <Accordion type="single" collapsible>
                    {/* vCISO section */}
                    <AccordionItem value="vciso">
                      <AccordionTrigger className="px-2 text-sm text-foreground">
                        vCISO
                      </AccordionTrigger>
                      <AccordionContent className="px-2 space-y-1">
                        {availableAgents.filter((a) => a.system_role === "CISO").length === 0 ? (
                          <p className="text-xs text-muted-foreground">No CISO agents yet.</p>
                        ) : (
                          availableAgents
                            .filter((a) => a.system_role === "CISO")
                            .map((agent) => (
                              <div key={agent.id} className="flex items-center space-x-2 py-0.5">
                                <Checkbox
                                  id={`group-agent-${agent.id}`}
                                  checked={selectedAgentIds.has(agent.id)}
                                  onCheckedChange={() => toggleAgent(agent.id)}
                                  className="rounded-none"
                                />
                                <Label
                                  htmlFor={`group-agent-${agent.id}`}
                                  className="text-sm font-normal cursor-pointer text-muted-foreground flex flex-col"
                                >
                                  <span>{agent.full_name || "Unnamed user"}</span>
                                  <span className="text-[11px] text-primary">CISO</span>
                                </Label>
                              </div>
                            ))
                        )}
                      </AccordionContent>
                    </AccordionItem>

                    {/* vSOC section */}
                    <AccordionItem value="vsoc">
                      <AccordionTrigger className="px-2 text-sm text-foreground">
                        vSOC Manager
                      </AccordionTrigger>
                      <AccordionContent className="px-2 space-y-1">
                        {availableAgents.filter((a) => a.system_role === "SOC (Legacy)").length === 0 ? (
                          <p className="text-xs text-muted-foreground">No SOC agents yet.</p>
                        ) : (
                          availableAgents
                            .filter((a) => a.system_role === "SOC (Legacy)")
                            .map((agent) => (
                              <div key={agent.id} className="flex items-center space-x-2 py-0.5">
                                <Checkbox
                                  id={`group-agent-${agent.id}`}
                                  checked={selectedAgentIds.has(agent.id)}
                                  onCheckedChange={() => toggleAgent(agent.id)}
                                  className="rounded-none"
                                />
                                <Label
                                  htmlFor={`group-agent-${agent.id}`}
                                  className="text-sm font-normal cursor-pointer text-muted-foreground flex flex-col"
                                >
                                  <span>{agent.full_name || "Unnamed user"}</span>
                                  <span className="text-[11px] text-primary">SOC (Legacy)</span>
                                </Label>
                              </div>
                            ))
                        )}
                      </AccordionContent>
                    </AccordionItem>

                    {/* vCyberSec Auditor section */}
                    <AccordionItem value="vauditor">
                      <AccordionTrigger className="px-2 text-sm text-foreground">
                        vCyberSec Auditor
                      </AccordionTrigger>
                      <AccordionContent className="px-2 space-y-1">
                        {availableAgents.filter((a) => a.system_role === "Auditor (Legacy)").length === 0 ? (
                          <p className="text-xs text-muted-foreground">No Auditor agents yet.</p>
                        ) : (
                          availableAgents
                            .filter((a) => a.system_role === "Auditor (Legacy)")
                            .map((agent) => (
                              <div key={agent.id} className="flex items-center space-x-2 py-0.5">
                                <Checkbox
                                  id={`group-agent-${agent.id}`}
                                  checked={selectedAgentIds.has(agent.id)}
                                  onCheckedChange={() => toggleAgent(agent.id)}
                                  className="rounded-none"
                                />
                                <Label
                                  htmlFor={`group-agent-${agent.id}`}
                                  className="text-sm font-normal cursor-pointer text-muted-foreground flex flex-col"
                                >
                                  <span>{agent.full_name || "Unnamed user"}</span>
                                  <span className="text-[11px] text-primary">Auditor (Legacy)</span>
                                </Label>
                              </div>
                            ))
                        )}
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                )}
              </div>
            </ScrollArea>
          </div>

          <DialogFooter className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="border-border"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!name.trim() || isSubmitting}
              className="bg-primary hover:bg-primary/90"
            >
              {isSubmitting ? "Creating..." : "Create Group"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

