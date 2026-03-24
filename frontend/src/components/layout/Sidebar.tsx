import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Shield,
  AlertTriangle,
  FileCheck,
  BarChart3,
  Users,
  Settings,
  MessageSquare,
  Activity,
  BookOpen,
  FileText,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Cpu,
  UserCog,
  Bot,
  Loader2,
  ChevronDown,
  ChevronRight as ChevronRightIcon, 
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import { StatusBadge } from "@/components/ui/StatusBadge";

type SidebarRole = "Super Admin" | "admin" | "ciso" | "soc" | "auditor" | "operational" | "executive";

interface SubItem {
  label: string;
  href: string;
}

interface NavItem {
  label: string;
  icon: React.ElementType;
  href: string;
  roles?: SidebarRole[];
  subItems?: SubItem[]; // New support for dropdowns
}



// 1. REFACTORED DATA STRUCTURE
// 1. UPDATE THE NAVITEMS ARRAY
const navItems: NavItem[] = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
  
  // --- Dropdown 1: ConversX Advisor ---
  { 
    label: "CyberX Advisors", 
    icon: MessageSquare, 
    href: "/conversx/ciso",
    subItems: [
      { label: "Overview", href: "/advisorx/advisors/dashboard" },
      { label: "CISO Advisor", href: "/conversx/ciso" },
      { label: "Multi Agent", href: "/conversx/multi-agent" }
    ]
  },
  { 
    label: "Operations", 
    icon: Activity, 
    href: "/operations",
    roles: ["admin", "ciso", "soc", "operational","auditor", "executive"],
    subItems: [
      { label: "SOC Operations", href: "/operations" },
      { label: "Compliance Center", href: "/compliance" },
      { label: "Risks", href: "/risks"},
      { label: "Reports", href: "/reports"}
    ],
  },

  // { label: "Operations", icon: Activity, href: "/operations", roles: ["admin", "ciso", "soc", "operational"] },
  { label: "Admin", icon: UserCog, href: "/admin", roles: ["admin"] },
  { label: "User Management", icon: Users, href: "/user-management", roles: ["admin"] },
  { label: "Users", icon: Users, href: "/users", roles: ["admin", "ciso"] },

  // --- Dropdown 2: Agents (New Structure) ---
  { 
    label: "Agents", 
    icon: Bot, 
    href: "/agents", // Default if clicked collapsed
    subItems: [
      { label: "Agents Activity", href: "/agents" },     // Renamed from 'Agents'
      { label: "Advisors", href: "/advisors" },          // Moved from top-level
      { label: "Digital Twin", href: "/simulation" }     // Moved from top-level
    ]
  },
  { 
    label: "Sovereignity Layers", 
    icon: Cpu, 
    href: "/", // Default if clicked collapsed
    subItems: [
      { label: "GRC Layer", href: "#" },     
      { label: "Policy Layer", href: "#" },        
      { label: "Access Control Layer", href: "#" },
      { label: "Audit Layer", href: "#" },
    ]
  },

    { 
    label: "Knowledgebase", 
    icon: FileCheck, 
    roles: ["admin", "ciso", "soc", "operational"],
    href: "/", // Default if clicked collapsed
    subItems: [
      { label: "Policies", href: "/policies" },     
      { label: "Playbooks", href: "/playbooks" },        
    ]
  },
  // { label: "Compliance", icon: FileCheck, href: "/compliance", roles: ["admin", "ciso", "auditor", "executive"] },
  // { label: "Risks", icon: AlertTriangle, href: "/risks", roles: ["admin", "ciso", "auditor", "executive"] },
  // { label: "Reports", icon: BarChart3, href: "/reports", roles: ["admin", "ciso", "auditor", "executive"] },
  
  // REMOVED "Digital Twin" from here (moved to Agents dropdown)
  // REMOVED "Advisors" from here (moved to Agents dropdown)

  // { label: "Policies", icon: FileText, href: "/policies", roles: ["admin", "ciso", "auditor"] },
  // { label: "Playbooks", icon: BookOpen, href: "/playbooks", roles: ["admin", "ciso", "soc", "operational"] },
  { label: "Settings", icon: Settings, href: "/settings", roles: ["admin"] },
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  // 2. GENERIC STATE FOR ANY DROPDOWN
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    "AdvisorX": false,
    "Agents": false, // Default open
    "Operations": false
  });
  
  const location = useLocation();
  const navigate = useNavigate();
  const { user, role, signOut, isLoading } = useAuth();

  const handleLogout = async () => {
    await signOut();
    navigate("/login");
  };

  const toggleMenu = (label: string) => {
    setOpenMenus((prev) => ({
      ...prev,
      [label]: !prev[label],
    }));
  };

  const effectiveRole: SidebarRole | null =
    role === "Super Admin" ? "admin" : (role as SidebarRole | null);

  const filteredNavItems = navItems.filter((item) => {
    if (!item.roles) return true;
    if (!effectiveRole) return false;
    return item.roles.includes(effectiveRole);
  });

  const userInitials = user?.email?.slice(0, 2).toUpperCase() || "??";
  const userEmail = user?.email || "Loading...";

  const getRoleBadgeStatus = () => {
    switch (effectiveRole) {
      case "Super Admin":
      case "admin": return "critical";
      case "ciso": return "high";
      case "soc":
      case "operational": return "medium";
      case "auditor":
      case "executive": return "low";
      default: return "inactive";
    }
  };

  const getRoleDisplayName = () => {
    // ... (Your existing logic here is fine, omitted for brevity) ...
    return effectiveRole ? effectiveRole.toUpperCase() : "NO ROLE"; 
  };

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 z-40 h-screen flex flex-col bg-sidebar border-r border-sidebar-border transition-all duration-300",
        collapsed ? "w-14" : "w-60"
      )}
    >
      {/* Logo Section */}
      <div className="flex items-center gap-3 p-4 border-b border-sidebar-border">
        <div className="relative flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10 glow-primary">
          <Shield className="w-6 h-6 text-primary" />
        </div>
        {!collapsed && (
          <div className="flex flex-col animate-fade-in">
            <span className="font-bold text-lg text-foreground tracking-tight">CyberX</span>
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Agentic AI Platform</span>
          </div>
        )}
      </div>

      {/* Navigation Loop */}
      <nav className="flex-1 overflow-y-auto py-4 px-3">
        <ul className="space-y-1">
          {filteredNavItems.map((item) => {
            const Icon = item.icon;
            const isMenuOpen = openMenus[item.label];
            const hasSubItems = item.subItems && item.subItems.length > 0;
            
            // Check if any child is active to highlight parent
            const isChildActive = hasSubItems && item.subItems?.some(sub => location.pathname === sub.href);
            const isActive = location.pathname === item.href || isChildActive;

            // --- RENDER LOGIC FOR ITEMS WITH SUBMENUS (DROPDOWNS) ---
            if (hasSubItems) {
              return (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => {
                      if (collapsed) {
                        navigate(item.href); // Navigate to default if collapsed
                        return;
                      }
                      toggleMenu(item.label);
                    }}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200",
                      "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      isActive ? "nav-link-active text-primary" : "text-sidebar-foreground"
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={cn("w-5 h-5 shrink-0", isActive && "text-primary")} />
                      {!collapsed && <span className="animate-fade-in">{item.label}</span>}
                    </span>
                    {!collapsed && (
                      <span className="ml-2 text-muted-foreground">
                        {isMenuOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRightIcon className="w-4 h-4" />}
                      </span>
                    )}
                  </button>

                  {/* Submenu Items */}
                  {!collapsed && isMenuOpen && (
                    <ul className="mt-1 ml-8 space-y-1 animate-in slide-in-from-top-1 duration-200">
                      {item.subItems!.map((sub) => (
                        <li key={sub.href}>
                          <Link
                            to={sub.href}
                            className={cn(
                              "flex items-center gap-2 px-2 py-1.5 rounded-md text-xs font-medium transition-all duration-200",
                              "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                              location.pathname === sub.href
                                ? "bg-sidebar-accent text-primary"
                                : "text-sidebar-foreground"
                            )}
                          >
                            <span>{sub.label}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            }

            // --- RENDER LOGIC FOR STANDARD ITEMS ---
            const linkContent = (
              <Link
                to={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200",
                  "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  isActive ? "nav-link-active text-primary" : "text-sidebar-foreground"
                )}
              >
                <Icon className={cn("w-5 h-5 shrink-0", isActive && "text-primary")} />
                {!collapsed && <span className="animate-fade-in">{item.label}</span>}
              </Link>
            );

            if (collapsed) {
              return (
                <li key={item.href}>
                  <Tooltip delayDuration={0}>
                    <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                    <TooltipContent side="right" className="font-medium">
                      {item.label}
                    </TooltipContent>
                  </Tooltip>
                </li>
              );
            }

            return <li key={item.href}>{linkContent}</li>;
          })}
        </ul>
      </nav>

      {/* Footer (User Profile & Logout) */}
      <div className="p-3 border-t border-sidebar-border">
         {/* ... (Your existing footer code remains exactly the same) ... */}
         {/* Copy/Paste your Footer div content here to finish the component */}
         <div
          className={cn(
            "flex items-center gap-3 p-2 mb-2 rounded-lg bg-sidebar-accent/50",
            collapsed && "justify-center"
          )}
        >
          <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
            <span className="text-sm font-semibold text-primary">{userInitials}</span>
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0 animate-fade-in">
              <p className="text-sm font-medium truncate">{userEmail}</p>
              <div className="flex items-center gap-2">
                 {/* Re-add your badge logic here */}
                 <StatusBadge status={getRoleBadgeStatus()} label={getRoleDisplayName()} />
              </div>
            </div>
          )}
        </div>
        
        <Button variant="ghost" onClick={handleLogout} className={cn("w-full justify-start text-muted-foreground", collapsed && "justify-center px-2")}>
             <LogOut className="w-4 h-4" />
             {!collapsed && <span className="ml-2">Logout</span>}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setCollapsed(!collapsed)} className={cn("w-full mt-2 text-muted-foreground", collapsed && "justify-center")}>
            {collapsed ? <ChevronRightIcon className="w-4 h-4" /> : <><ChevronLeft className="w-4 h-4" /><span className="ml-2">Collapse</span></>}
        </Button>
      </div>
    </aside>
  );
}