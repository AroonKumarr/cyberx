import { Link, useLocation, useNavigate } from "react-router-dom";
import { ReactNode, useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, MessageSquare, Bot, Users, Brain,
  ShoppingBag, BarChart2, PlugZap, Shield, Bell,
  ChevronRight, Menu, X, ExternalLink, LogOut, User, Download, UserCog, Network,
  MessageCircle 
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
}

const NAV: NavItem[] = [
  { label: "Dashboard", href: "/advisorx/advisors/dashboard", icon: LayoutDashboard },
  { label: "Personal Advisor", href: "/advisorx/advisors/chat-ciso", icon: MessageCircle },
  { label: "Multi-Agent Chat", href: "/advisorx/advisors/chat", icon: MessageSquare },
  { label: "Team Digital Twin", href: "/advisorx/advisors/team-twin", icon: Users },
  { label: "Org Chart", href: "/advisorx/advisors/org-chart", icon: Network },
  { label: "Advisor Builder", href: "/advisorx/advisors/builder", icon: Bot },
  { label: "Twin Management", href: "/advisorx/advisors/twin-admin", icon: UserCog },
  { label: "Twin Memory", href: "/advisorx/advisors/twin-memory", icon: Brain },
  { label: "Cyber Memory", href: "/advisorx/advisors/memory", icon: Brain },
  { label: "Marketplace", href: "/advisorx/advisors/marketplace", icon: ShoppingBag },
  { label: "Analytics", href: "/advisorx/advisors/analytics", icon: BarChart2 },
  { label: "Integrations", href: "/advisorx/advisors/integrations", icon: PlugZap },
  { label: "Governance", href: "/advisorx/advisors/governance", icon: Shield },
  { label: "Notifications", href: "/advisorx/advisors/notifications", icon: Bell },
];

interface CyberXLayoutProps {
  children: ReactNode;
  title: string;
  breadcrumb?: string[];
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  "Super Admin": "Super Admin",
  ciso: "CISO",
  soc: "SOC",
  operational: "Operational",
  executive: "Executive",
  auditor: "Auditor",
};

const ROLE_COLORS: Record<string, string> = {
  admin: "bg-destructive/20 text-destructive border-destructive/40",
  "Super Admin": "bg-destructive/20 text-destructive border-destructive/40",
  ciso: "bg-[hsl(267_90%_66%/0.2)] text-[hsl(267_90%_66%)] border-[hsl(267_90%_66%/0.4)]",
  soc: "bg-primary/20 text-primary border-primary/40",
  operational: "bg-secondary/40 text-foreground border-border/60",
  executive: "bg-secondary/40 text-foreground border-border/60",
  auditor: "bg-secondary/40 text-foreground border-border/60",
};

function UserDropdown() {
  const { user, role, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const initials = user?.email?.slice(0, 2).toUpperCase() ?? "??";

  const { data: profile } = useQuery({
    queryKey: ["advisorx-user-header", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();
      if (error) return null;
      const fullName =
        typeof (data as { full_name: string | null } | null)?.full_name === "string"
          ? ((data as { full_name: string | null }).full_name ?? "").trim()
          : "";
      return fullName.length > 0 ? fullName : null;
    },
    staleTime: 5 * 60 * 1000,
  });

  const metaDisplay =
    (user?.user_metadata?.full_name as string | undefined) ??
    (user?.user_metadata?.display_name as string | undefined) ??
    "";

  const resolvedName = (metaDisplay || profile || "").trim();

  const primaryLine = resolvedName.length > 0 ? resolvedName : user?.email ?? "";
  const secondaryLine =
    resolvedName.length > 0 && user?.email && user.email !== resolvedName ? user.email : "";

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="h-8 w-8 rounded-full border border-border bg-secondary/80 flex items-center justify-center text-xs font-semibold text-foreground hover:border-primary transition-colors"
      >
        {initials}
      </button>
      {open && (
        <div className="absolute right-0 top-10 z-50 w-64 rounded-xl border border-border/80 bg-popover/95 backdrop-blur-lg p-3 shadow-xl space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-semibold">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">{primaryLine}</p>
                {secondaryLine && (
                  <p className="text-[10px] text-muted-foreground truncate">{secondaryLine}</p>
                )}
              </div>
            </div>
            {role && (
              <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold", ROLE_COLORS[role] ?? "bg-secondary text-foreground border-border")}>
                {ROLE_LABELS[role] ?? role}
              </span>
            )}
          </div>
          <div className="border-t border-border/40" />
          <button
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground transition-all"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}

export function CyberXLayout({ children, title, breadcrumb }: CyberXLayoutProps) {
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex min-h-screen w-full">
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 flex flex-col border-r border-sidebar-border bg-sidebar transition-all duration-300",
          sidebarOpen ? "w-60" : "w-14"
        )}
      >
        {/* Brand — click to go back to CyberX */}
        <Link to="/dashboard" className="flex h-14 shrink-0 items-center gap-3 border-b border-sidebar-border px-4 hover:bg-sidebar-accent/60 transition-colors">
          <div className="h-8 w-8 shrink-0 rounded-lg bg-primary/20 flex items-center justify-center">
            <Shield className="h-4 w-4 text-primary" />
          </div>
          {sidebarOpen && (
            <div className="overflow-hidden">
              <p className="truncate font-display text-sm font-semibold text-foreground">CyberX</p>
              <p className="truncate text-[10px] text-muted-foreground">AdvisorX</p>
            </div>
          )}
        </Link>
        <button
          onClick={(e) => { e.preventDefault(); setSidebarOpen((v) => !v); }}
          className="absolute right-2 top-4 shrink-0 rounded p-1 text-muted-foreground hover:text-foreground z-10"
        >
          {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-4 space-y-0.5 px-2">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                to={item.href}
                className={cn(
                  "flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-all",
                  active
                    ? "bg-sidebar-accent text-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
                )}
                style={active ? { boxShadow: "inset 3px 0 0 hsl(var(--primary))" } : {}}
              >
                <item.icon className={cn("h-4 w-4 shrink-0", active ? "text-primary" : "")} />
                {sidebarOpen && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        {sidebarOpen && (
          <div className="border-t border-sidebar-border px-4 py-3 space-y-2">
            <Link to="/advisorx/install" className="flex items-center gap-2 text-xs text-primary hover:text-foreground font-medium">
              <Download className="h-3 w-3" /> Install App
            </Link>
            <Link to="/dashboard" className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
              <ExternalLink className="h-3 w-3" /> Back to CyberX
            </Link>
          </div>
        )}
      </aside>

      {/* Main */}
      <div className={cn("flex flex-1 flex-col transition-all duration-300", sidebarOpen ? "ml-60" : "ml-14")}>
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-border/80 bg-background/80 px-6 backdrop-blur-md">
          {breadcrumb && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {breadcrumb.map((b, i) => (
                <span key={b} className="flex items-center gap-1.5">
                  {i > 0 && <ChevronRight className="h-3 w-3" />}
                  <span className={i === breadcrumb.length - 1 ? "text-foreground" : ""}>{b}</span>
                </span>
              ))}
            </div>
          )}
          <div className="ml-auto flex items-center gap-3">
            <span className="cyberx-pill">ConversX Engine</span>
            <UserDropdown />
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 space-y-6 p-6">
          <h1 className="cyberx-title">{title}</h1>
          {children}
        </main>
      </div>
    </div>
  );
}
