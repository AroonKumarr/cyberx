import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, User, Mail, Lock, Phone, Shield, ToggleLeft, Users } from "lucide-react";
import { Database } from "@/integrations/supabase/types";

type DbAppRole = Database["public"]["Enums"]["app_role"];

interface AddUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: CreateUserData) => void;
  isLoading: boolean;
}

export interface CreateUserData {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  persona: string;
  role: DbAppRole;
  secondary_roles: string[]; // Array of role_type enum values
  is_active: boolean;
}

const AVAILABLE_ROLES: { value: DbAppRole; label: string }[] = [
  { value: "Super Admin", label: "Super Admin" },
  { value: "admin", label: "Admin" },
  { value: "ciso", label: "CISO" },
  { value: "operational", label: "Operational" },
  { value: "executive", label: "Executive" },
  { value: "soc", label: "SOC (Legacy)" },
  { value: "auditor", label: "Auditor (Legacy)" },
];

// Available secondary roles (role_type enum values)
// Excludes "No Role" and maps app roles to role_type enum format
const AVAILABLE_SECONDARY_ROLES: { value: string; label: string }[] = [
  { value: "Super Admin", label: "Super Admin" },
  { value: "Admin", label: "Admin" },
  { value: "CISO", label: "CISO" },
  { value: "Operational", label: "Operational" },
  { value: "Executive", label: "Executive" },
  { value: "SOC (Legacy)", label: "SOC (Legacy)" },
  { value: "Auditor (Legacy)", label: "Auditor (Legacy)" },
];

export function AddUserDialog({ open, onOpenChange, onSubmit, isLoading }: AddUserDialogProps) {
  const [formData, setFormData] = useState<CreateUserData>({
    email: "",
    password: "",
    full_name: "",
    phone: "",
    persona: "",
    role: "operational",
    secondary_roles: [],
    is_active: true,
  });
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.full_name.trim()) {
      newErrors.full_name = "Full name is required";
    }

    if (!formData.email.trim()) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Invalid email format";
    }

    if (!formData.password) {
      newErrors.password = "Password is required";
    } else if (formData.password.length < 6) {
      newErrors.password = "Password must be at least 6 characters";
    }

    if (formData.password !== confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match";
    }

    if (!formData.role) {
      newErrors.role = "Role is required";
    }

    if (!formData.persona.trim()) {
      newErrors.persona = "Persona is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateForm()) {
      console.log("AddUserDialog submitting formData:", formData); // Debug log
      console.log("Secondary roles being submitted:", formData.secondary_roles); // Debug log
      onSubmit(formData);
    }
  };

  const resetForm = () => {
    setFormData({
      email: "",
      password: "",
      full_name: "",
      phone: "",
      persona: "",
      role: "operational",
      secondary_roles: [],
      is_active: true,
    });
    setConfirmPassword("");
    setErrors({});
  };

  // Map app role to role_type enum value for secondary roles
  const appRoleToRoleType = (role: DbAppRole): string => {
    switch (role) {
      case "Super Admin":
        return "Super Admin";
      case "admin":
        return "Admin";
      case "ciso":
        return "CISO";
      case "operational":
        return "Operational";
      case "executive":
        return "Executive";
      case "soc":
        return "SOC (Legacy)";
      case "auditor":
        return "Auditor (Legacy)";
      default:
        return "";
    }
  };

  // Get available secondary roles (exclude primary role)
  const getAvailableSecondaryRoles = () => {
    const primaryRoleType = appRoleToRoleType(formData.role);
    return AVAILABLE_SECONDARY_ROLES.filter((r) => r.value !== primaryRoleType);
  };

  const handleSecondaryRoleToggle = (roleValue: string) => {
    setFormData((prev) => {
      const currentRoles = prev.secondary_roles || [];
      const newRoles = currentRoles.includes(roleValue)
        ? currentRoles.filter((r) => r !== roleValue)
        : [...currentRoles, roleValue];
      console.log("Toggling secondary role:", roleValue, "Current roles:", currentRoles, "New roles:", newRoles); // Debug log
      return { ...prev, secondary_roles: newRoles };
    });
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      resetForm();
    }
    onOpenChange(newOpen);
  };

  const getPasswordStrength = (password: string): { label: string; color: string } => {
    if (password.length === 0) return { label: "", color: "" };
    if (password.length < 6) return { label: "Too short", color: "text-destructive" };
    if (password.length < 8) return { label: "Weak", color: "text-orange-500" };
    if (password.length < 12 && /[A-Z]/.test(password) && /[0-9]/.test(password)) {
      return { label: "Medium", color: "text-yellow-500" };
    }
    if (password.length >= 12 && /[A-Z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) {
      return { label: "Strong", color: "text-green-500" };
    }
    return { label: "Medium", color: "text-yellow-500" };
  };

  const passwordStrength = getPasswordStrength(formData.password);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[500px] bg-card border-border">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold flex items-center gap-2">
            <User className="w-5 h-5 text-primary" />
            Add New User
          </DialogTitle>
          <DialogDescription>
            Create a new user account with role assignment.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* User Information Section */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <User className="w-4 h-4" />
              User Information
            </h3>
            
            <div className="space-y-2">
              <Label htmlFor="full_name">Full Name *</Label>
              <Input
                id="full_name"
                placeholder="Enter full name"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                className={errors.full_name ? "border-destructive" : ""}
                autoFocus
              />
              {errors.full_name && (
                <p className="text-xs text-destructive">{errors.full_name}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email Address *</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="user@example.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className={`pl-10 ${errors.email ? "border-destructive" : ""}`}
                />
              </div>
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="persona">Persona *</Label>
              <Input
                id="persona"
                placeholder="e.g. SOC Analyst, CISO, Executive stakeholder"
                value={formData.persona}
                onChange={(e) => setFormData({ ...formData, persona: e.target.value })}
                className={errors.persona ? "border-destructive" : ""}
              />
              {errors.persona && (
                <p className="text-xs text-destructive">{errors.persona}</p>
              )}
            </div>
          </div>

          {/* Security Section */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Lock className="w-4 h-4" />
              Security / Access
            </h3>

            <div className="space-y-2">
              <Label htmlFor="password">Password *</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="password"
                  type="text"
                  placeholder="Enter password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className={`pl-10 ${errors.password ? "border-destructive" : ""}`}
                />
              </div>
              <div className="flex justify-between items-center">
                {errors.password && (
                  <p className="text-xs text-destructive">{errors.password}</p>
                )}
                {passwordStrength.label && (
                  <p className={`text-xs ${passwordStrength.color} ml-auto`}>
                    {passwordStrength.label}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm Password *</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="confirmPassword"
                  type="text"
                  placeholder="Confirm password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`pl-10 ${errors.confirmPassword ? "border-destructive" : ""}`}
                />
              </div>
              {errors.confirmPassword && (
                <p className="text-xs text-destructive">{errors.confirmPassword}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="role">Primary Role Assignment *</Label>
              <div className="relative">
                <Shield className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" />
                <Select
                  value={formData.role}
                  onValueChange={(value) => {
                    const newRole = value as DbAppRole;
                    const newPrimaryRoleType = appRoleToRoleType(newRole);
                    // Remove primary role from secondary roles if it was there
                    setFormData({
                      ...formData,
                      role: newRole,
                      secondary_roles: formData.secondary_roles.filter((r) => r !== newPrimaryRoleType),
                    });
                  }}
                >
                  <SelectTrigger className={`pl-10 ${errors.role ? "border-destructive" : ""}`}>
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    {AVAILABLE_ROLES.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {errors.role && (
                <p className="text-xs text-destructive">{errors.role}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Secondary Roles (Optional)</Label>
              <p className="text-xs text-muted-foreground mb-2">
                Assign additional roles. User will have permissions from both primary and secondary roles.
              </p>
              <div className="space-y-2 p-3 rounded-lg border bg-muted/30">
                {getAvailableSecondaryRoles().map((role) => (
                  <div key={role.value} className="flex items-center space-x-2">
                    <Checkbox
                      id={`secondary-${role.value}`}
                      checked={formData.secondary_roles.includes(role.value)}
                      onCheckedChange={(checked) => {
                        console.log("Checkbox changed for role:", role.value, "Checked:", checked); // Debug log
                        handleSecondaryRoleToggle(role.value);
                      }}
                    />
                    <Label
                      htmlFor={`secondary-${role.value}`}
                      className="text-sm font-normal cursor-pointer"
                    >
                      {role.label}
                    </Label>
                  </div>
                ))}
                {getAvailableSecondaryRoles().length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    No additional roles available (all roles are already assigned as primary).
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Contact Information Section */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Phone className="w-4 h-4" />
              Contact Information
            </h3>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number (Optional)</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="phone"
                  type="tel"
                  placeholder="+1 (555) 000-0000"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="pl-10"
                />
              </div>
            </div>
          </div>

          {/* Account Status Section */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <ToggleLeft className="w-4 h-4" />
              Account Status
            </h3>

            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
              <div className="space-y-0.5">
                <Label htmlFor="is_active" className="text-sm font-medium">
                  Account Active
                </Label>
                <p className="text-xs text-muted-foreground">
                  User can log in immediately after creation
                </p>
              </div>
              <Switch
                id="is_active"
                checked={formData.is_active}
                onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                "Add User"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
