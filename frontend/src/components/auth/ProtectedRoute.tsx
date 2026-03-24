import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Loader2 } from "lucide-react";

// Route roles; "Super Admin" matches DB value and is treated as Admin equivalent.
type RouteRole =
  | "Super Admin"
  | "admin"
  | "ciso"
  | "soc"
  | "auditor"
  | "operational"
  | "executive";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles?: RouteRole[];
}

function AccessGate({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6">
        <h1 className="text-lg font-semibold text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children, requiredRoles }: ProtectedRouteProps) {
  const { user, role, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // If specific roles are required, check if user has one of them.
  // "Super Admin" should have all Admin permissions, so treat it as Admin for routing.
  if (requiredRoles && requiredRoles.length > 0) {
    if (!role) {
      return (
        <AccessGate
          title="Access pending"
          description="Your account is signed in, but a role hasn’t been assigned yet (or permissions are still syncing). Please contact your Super Admin."
        />
      );
    }

    const typedRole = role as RouteRole;

    const isAllowed =
      requiredRoles.includes(typedRole) ||
      (typedRole === "Super Admin" && requiredRoles.includes("admin")) ||
      (typedRole === "admin" && requiredRoles.includes("Super Admin"));

    if (!isAllowed) {
      return (
        <AccessGate
          title="Access denied"
          description="Your current role doesn’t have access to this area. If you believe this is an error, contact your Super Admin to update your permissions."
        />
      );
    }
  }

  return <>{children}</>;
}
