import { useState, useEffect } from "react";
import { CyberXLayout } from "@/components/cyberx-allies/CyberXLayout";
import { alliesSupabase as supabase } from "@/integrations/cyberx-allies/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Users, Bot, Loader2, Globe, UserX, Briefcase,
  ChevronDown, ChevronRight, Network, Crown, Shield
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/* ── Types ─────────────────────────────────── */

interface Colleague {
  id: string;
  display_name: string;
  department: string | null;
  job_title: string | null;
  is_former_employee: boolean;
  advisor_id: string | null;
  advisor_name?: string;
  advisor_role?: string;
}

interface TeamColleagueLink {
  team_id: string;
  colleague_id: string;
  role: string | null;
}

interface Team {
  id: string;
  name: string;
  description: string | null;
  region: string | null;
}

interface OrgTeam extends Team {
  members: { colleague: Colleague; role: string }[];
}

/* ── Role badge styles ─────────────────────── */

const ROLE_STYLES: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
  lead: { bg: "bg-accent/20 border-accent/40", text: "text-accent", icon: <Crown className="h-2.5 w-2.5" /> },
  member: { bg: "bg-secondary/60 border-border/40", text: "text-muted-foreground", icon: null },
  admin: { bg: "bg-primary/20 border-primary/40", text: "text-primary", icon: <Shield className="h-2.5 w-2.5" /> },
};

function RoleBadge({ role }: { role: string }) {
  const s = ROLE_STYLES[role] || ROLE_STYLES.member;
  return (
    <span className={cn("inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider min-w-0 max-w-full overflow-hidden", s.bg, s.text)} title={role}>
      {s.icon}<span className="truncate">{role}</span>
    </span>
  );
}

/* ── Cross-team indicator ──────────────────── */

function CrossTeamBadges({ colleagueId, allLinks, teams }: { colleagueId: string; allLinks: TeamColleagueLink[]; teams: Team[] }) {
  const teamIds = allLinks.filter(l => l.colleague_id === colleagueId).map(l => l.team_id);
  if (teamIds.length <= 1) return null;
  const otherTeams = teams.filter(t => teamIds.includes(t.id));
  return (
    <div className="flex flex-wrap gap-1 mt-0.5 min-w-0">
      {otherTeams.map(t => (
        <Tooltip key={t.id}>
          <TooltipTrigger asChild>
            <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 border border-primary/20 px-1.5 py-0.5 text-[7px] font-medium text-primary cursor-default max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap" title={t.name}>
              <Network className="h-2 w-2 shrink-0" /><span className="truncate">{t.name}</span>
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">Cross-team: {t.name}{t.region ? ` (${t.region})` : ""}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}

/* ── Colleague Node ────────────────────────── */

function ColleagueNode({ colleague, role, allLinks, teams }: {
  colleague: Colleague; role: string; allLinks: TeamColleagueLink[]; teams: Team[];
}) {
  const initials = colleague.display_name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
  const isCrossTeam = allLinks.filter(l => l.colleague_id === colleague.id).length > 1;

  return (
    <div className={cn(
      "group relative flex items-start gap-2 rounded-lg border p-2.5 transition-all duration-200 min-w-0 overflow-hidden",
      colleague.is_former_employee
        ? "border-border/30 bg-secondary/20 opacity-70 hover:opacity-100"
        : "border-border/50 bg-card/60 hover:border-primary/40 hover:bg-card/80",
      isCrossTeam && "ring-1 ring-primary/20"
    )}>
      {/* Avatar */}
      <div className={cn(
        "shrink-0 h-8 w-8 rounded-full flex items-center justify-center text-[10px] font-bold border",
        colleague.is_former_employee
          ? "bg-muted/40 border-border/40 text-muted-foreground"
          : "bg-primary/15 border-primary/30 text-primary"
      )}>
        {colleague.is_former_employee ? <UserX className="h-3 w-3" /> : initials}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0 overflow-hidden space-y-0.5">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <span className={cn("text-xs font-semibold truncate min-w-0", colleague.is_former_employee ? "text-muted-foreground line-through" : "text-foreground")} title={colleague.display_name}>
            {colleague.display_name}
          </span>
          <RoleBadge role={role} />
          {colleague.is_former_employee && (
            <span className="text-[8px] font-medium text-destructive/80 uppercase tracking-wider shrink-0">Former</span>
          )}
        </div>

        {colleague.job_title && (
          <p className="text-[10px] text-muted-foreground flex items-center gap-1 min-w-0 overflow-hidden" title={colleague.job_title}>
            <Briefcase className="h-2.5 w-2.5 shrink-0" /><span className="truncate">{colleague.job_title}</span>
          </p>
        )}

        {colleague.advisor_name && (
          <p className="text-[9px] text-primary/80 flex items-center gap-1 min-w-0 overflow-hidden" title={colleague.advisor_name + (colleague.advisor_role ? ` (${colleague.advisor_role})` : "")}>
            <Bot className="h-2.5 w-2.5 shrink-0" /><span className="truncate">{colleague.advisor_name}{colleague.advisor_role ? ` (${colleague.advisor_role})` : ""}</span>
          </p>
        )}

        <CrossTeamBadges colleagueId={colleague.id} allLinks={allLinks} teams={teams} />
      </div>
    </div>
  );
}

/* ── Team Card ─────────────────────────────── */

function TeamCard({ team, allLinks, allTeams }: { team: OrgTeam; allLinks: TeamColleagueLink[]; allTeams: Team[] }) {
  const [expanded, setExpanded] = useState(true);
  const leads = team.members.filter(m => m.role === "lead");
  const members = team.members.filter(m => m.role !== "lead");
  const formerCount = team.members.filter(m => m.colleague.is_former_employee).length;
  const crossTeamCount = team.members.filter(m => allLinks.filter(l => l.colleague_id === m.colleague.id).length > 1).length;

  return (
    <div className="relative">
      {/* Connector line from top */}
      <div className="absolute left-1/2 -top-6 w-px h-6 bg-gradient-to-b from-transparent to-border hidden lg:block" />

      <div className="cyberx-panel overflow-hidden min-w-0">
        {/* Header */}
        <button
          onClick={() => setExpanded(!expanded)}
          className="w-full flex items-center gap-2.5 p-3 hover:bg-secondary/30 transition-colors"
        >
          <div className="h-9 w-9 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center shrink-0">
            <Users className="h-4 w-4 text-accent" />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <h3 className="font-display text-sm text-foreground">{team.name}</h3>
            <div className="flex items-center gap-2 text-[9px] text-muted-foreground mt-0.5">
              {team.region && <span className="flex items-center gap-1"><Globe className="h-3 w-3" />{team.region}</span>}
              <span>{team.members.length} members</span>
              {formerCount > 0 && <span className="text-destructive/70">{formerCount} former</span>}
              {crossTeamCount > 0 && <span className="text-primary">{crossTeamCount} cross-team</span>}
            </div>
          </div>
          {expanded ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
        </button>

        {/* Members */}
        {expanded && (
          <div className="px-3 pb-3 space-y-3">
            {/* Leads section */}
            {leads.length > 0 && (
              <div className="space-y-1.5 min-w-0">
                <p className="text-[9px] font-semibold uppercase tracking-widest text-accent/70 pl-0.5">Team Leads</p>
                <div className="grid gap-1.5 grid-cols-1 sm:grid-cols-2 min-w-0">
                  {leads.map(m => (
                    <ColleagueNode key={m.colleague.id} colleague={m.colleague} role={m.role} allLinks={allLinks} teams={allTeams} />
                  ))}
                </div>
              </div>
            )}

            {/* Divider */}
            {leads.length > 0 && members.length > 0 && (
              <div className="relative">
                <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border/30" /></div>
                <div className="relative flex justify-center">
                  <span className="bg-card px-2 text-[8px] uppercase tracking-widest text-muted-foreground">Members</span>
                </div>
              </div>
            )}

            {/* Members grid */}
            {members.length > 0 && (
              <div className="grid gap-1.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 min-w-0">
                {members.map(m => (
                  <ColleagueNode key={m.colleague.id} colleague={m.colleague} role={m.role} allLinks={allLinks} teams={allTeams} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Page ───────────────────────────────────── */

export function OrgChartPage() {
  const [teams, setTeams] = useState<OrgTeam[]>([]);
  const [rawTeams, setRawTeams] = useState<Team[]>([]);
  const [allLinks, setAllLinks] = useState<TeamColleagueLink[]>([]);
  const [loading, setLoading] = useState(true);

  // Stats
  const [stats, setStats] = useState({ totalColleagues: 0, crossTeam: 0, former: 0, withTwin: 0 });

  useEffect(() => {
    fetchAll();
  }, []);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [teamsRes, colleaguesRes, linksRes, advisorsRes] = await Promise.all([
        supabase.from("teams").select("*"),
        supabase.from("colleagues").select("*"),
        supabase.from("team_colleagues").select("*"),
        supabase.from("advisors").select("id, name, role"),
      ]);

      const tms: Team[] = teamsRes.data || [];
      const cols: Colleague[] = colleaguesRes.data || [];
      const links: TeamColleagueLink[] = (linksRes.data || []).map((l: any) => ({ team_id: l.team_id, colleague_id: l.colleague_id, role: l.role }));
      const advs = advisorsRes.data || [];

      // Enrich colleagues with advisor info
      const enriched = cols.map(c => {
        const adv = advs.find((a: any) => a.id === c.advisor_id);
        return { ...c, advisor_name: adv?.name, advisor_role: adv?.role };
      });

      // Build OrgTeams
      const orgTeams: OrgTeam[] = tms.map(t => ({
        ...t,
        members: links
          .filter(l => l.team_id === t.id)
          .map(l => {
            const col = enriched.find(c => c.id === l.colleague_id);
            return col ? { colleague: col, role: l.role || "member" } : null;
          })
          .filter(Boolean) as { colleague: Colleague; role: string }[],
      }));

      // Sort: leads first
      orgTeams.forEach(t => t.members.sort((a, b) => (a.role === "lead" ? -1 : 1) - (b.role === "lead" ? -1 : 1)));

      setRawTeams(tms);
      setAllLinks(links);
      setTeams(orgTeams);

      // Stats
      const crossTeamIds = new Set<string>();
      links.forEach(l => {
        if (links.filter(l2 => l2.colleague_id === l.colleague_id).length > 1) crossTeamIds.add(l.colleague_id);
      });
      setStats({
        totalColleagues: enriched.length,
        crossTeam: crossTeamIds.size,
        former: enriched.filter(c => c.is_former_employee).length,
        withTwin: enriched.filter(c => c.advisor_id).length,
      });
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <CyberXLayout title="Organization Chart" breadcrumb={["AdvisorX", "Team", "Org Chart"]}>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </CyberXLayout>
    );
  }

  return (
    <CyberXLayout title="Organization Chart" breadcrumb={["AdvisorX", "Team", "Org Chart"]}>
      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        {[
          { label: "Total People", value: stats.totalColleagues, icon: <Users className="h-3.5 w-3.5" />, color: "text-foreground" },
          { label: "Cross-Team", value: stats.crossTeam, icon: <Network className="h-3.5 w-3.5" />, color: "text-primary" },
          { label: "Digital Twins", value: stats.withTwin, icon: <Bot className="h-3.5 w-3.5" />, color: "text-accent" },
          { label: "Former Staff", value: stats.former, icon: <UserX className="h-3.5 w-3.5" />, color: "text-destructive/70" },
        ].map(s => (
          <div key={s.label} className="cyberx-panel p-2.5 flex items-center gap-2">
            <div className={cn("h-8 w-8 rounded-lg bg-secondary/60 border border-border/40 flex items-center justify-center", s.color)}>{s.icon}</div>
            <div className="min-w-0">
              <p className={cn("text-sm font-display font-bold", s.color)}>{s.value}</p>
              <p className="text-[9px] text-muted-foreground uppercase tracking-wider">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-2 mb-4 text-[9px]">
        <span className="text-muted-foreground uppercase tracking-wider font-semibold">Legend:</span>
        <RoleBadge role="lead" />
        <RoleBadge role="member" />
        <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 border border-primary/20 px-1.5 py-0.5 text-primary font-medium">
          <Network className="h-2 w-2" />Cross-Team
        </span>
        <span className="inline-flex items-center gap-0.5 text-destructive/70 font-medium">
          <UserX className="h-2.5 w-2.5" />Former Employee
        </span>
        <span className="inline-flex items-center gap-0.5 text-primary/80 font-medium">
          <Bot className="h-2.5 w-2.5" />Has Digital Twin
        </span>
      </div>

      {/* Teams hierarchy */}
      {teams.length === 0 ? (
        <div className="cyberx-panel p-8 text-center">
          <Network className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-xs text-muted-foreground">No teams found. Create teams in Team Digital Twin page first.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Top org node */}
          <div className="flex justify-center">
            <div className="cyberx-panel px-4 py-2 inline-flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-primary" />
              <span className="font-display text-xs text-foreground">CyberX Organization</span>
              <span className="text-[9px] text-muted-foreground ml-1.5">{teams.length} teams</span>
            </div>
          </div>

          {/* Connector */}
          <div className="flex justify-center">
            <div className="w-px h-6 bg-gradient-to-b from-border to-transparent" />
          </div>

          {/* Horizontal connector bar */}
          <div className="hidden lg:block relative mx-8">
            <div className="absolute top-0 left-0 right-0 h-px bg-border" />
            <div className="flex justify-around">
              {teams.map((_, i) => (
                <div key={i} className="w-px h-5 bg-border" />
              ))}
            </div>
          </div>

          {/* Team cards - single column on small, 2 on lg, 3 on xl; min-w-0 to prevent overflow */}
          <div className="grid grid-cols-1 gap-4 min-w-0 lg:grid-cols-2 xl:grid-cols-3">
            {teams.map(team => (
              <div key={team.id} className="min-w-0">
                <TeamCard team={team} allLinks={allLinks} allTeams={rawTeams} />
              </div>
            ))}
          </div>
        </div>
      )}
    </CyberXLayout>
  );
}
