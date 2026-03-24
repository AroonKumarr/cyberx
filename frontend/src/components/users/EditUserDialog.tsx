import { useState, useEffect } from "react";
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
import { Loader2, User, Mail, Lock, Phone, Shield, ToggleLeft, Pencil } from "lucide-react";
import { Database } from "@/integrations/supabase/types";
import { UserWithRole } from "@/hooks/useUserManagement";

type DbAppRole = Database["public"]["Enums"]["app_role"];

interface EditUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: UpdateUserData) => void;
  isLoading: boolean;
  user: UserWithRole | null;
}

export interface UpdateUserData {
  user_id: string;
  full_name: string;
  phone?: string;
  persona: string;
  role: DbAppRole;
  secondary_roles: string[]; // Array of role_type enum values
  is_active: boolean;
  password?: string;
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
const AVAILABLE_SECONDARY_ROLES: { value: string; label: string }[] = [
  { value: "Super Admin", label: "Super Admin" },
  { value: "Admin", label: "Admin" },
  { value: "CISO", label: "CISO" },
  { value: "Operational", label: "Operational" },
  { value: "Executive", label: "Executive" },
  { value: "SOC (Legacy)", label: "SOC (Legacy)" },
  { value: "Auditor (Legacy)", label: "Auditor (Legacy)" },
];

export function EditUserDialog({ open, onOpenChange, onSubmit, isLoading, user }: EditUserDialogProps) {
  const [formData, setFormData] = useState<Omit<UpdateUserData, 'user_id'>>({
    full_name: "",
    phone: "",
    persona: "",
    role: "operational",
    secondary_roles: [],
    is_active: true,
    password: "",
  });
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Map app role to role_type enum value
  const appRoleToRoleType = (role: DbAppRole | null): string => {
    if (!role) return "";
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
      if (currentRoles.includes(roleValue)) {
        return { ...prev, secondary_roles: currentRoles.filter((r) => r !== roleValue) };
      } else {
        return { ...prev, secondary_roles: [...currentRoles, roleValue] };
      }
    });
  };

  // Pre-fill form when user changes
  useEffect(() => {
    if (user) {
      setFormData({
        full_name: user.full_name || "",
        phone: user.phone || "",
        persona: user.persona || "",
        role: user.role || "operational",
        secondary_roles: user.secondary_roles || [],
        is_active: user.is_active !== false, // Default to true if undefined
        password: "",
      });
      setConfirmPassword("");
      setShowPassword(false);
      setErrors({});
    }
  }, [user]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.full_name.trim()) {
      newErrors.full_name = "Full name is required";
    }

    if (!formData.persona.trim()) {
      newErrors.persona = "Persona is required";
    }

    if (!formData.role) {
      newErrors.role = "Role is required";
    }

    // Only validate password if user is changing it
    if (showPassword && formData.password) {
      if (formData.password.length < 6) {
        newErrors.password = "Password must be at least 6 characters";
      }
      if (formData.password !== confirmPassword) {
        newErrors.confirmPassword = "Passwords do not match";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    
    if (validateForm()) {
      const submitData: UpdateUserData = {
        user_id: user.user_id,
        full_name: formData.full_name,
        phone: formData.phone,
        persona: formData.persona,
        role: formData.role,
        secondary_roles: formData.secondary_roles || [],
        is_active: formData.is_active,
      };
      
      // Only include password if it was changed
      if (showPassword && formData.password) {
        submitData.password = formData.password;
      }
      
      onSubmit(submitData);
    }
  };

  const resetForm = () => {
    setFormData({
      full_name: "",
      phone: "",
      persona: "",
      role: "operational",
      secondary_roles: [],
      is_active: true,
      password: "",
    });
    setConfirmPassword("");
    setShowPassword(false);
    setErrors({});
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

  const passwordStrength = getPasswordStrength(formData.password || "");

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[500px] bg-card border-border">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold flex items-center gap-2">
            <Pencil className="w-5 h-5 text-primary" />
            Edit User
          </DialogTitle>
          <DialogDescription>
            Update user information and role assignment.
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
              <Label htmlFor="edit_full_name">Full Name *</Label>
              <Input
                id="edit_full_name"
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
              <Label htmlFor="edit_email">Email Address</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="edit_email"
                  type="email"
                  value={user?.email || ""}
                  disabled
                  className="pl-10 opacity-60 cursor-not-allowed"
                />
              </div>
              <p className="text-xs text-muted-foreground">Email cannot be changed</p>
            </div>
          </div>

          {/* Security Section */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Lock className="w-4 h-4" />
              Security / Access
            </h3>

            <div className="space-y-2">
              <Label htmlFor="edit_role">Primary Role Assignment *</Label>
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
                      id={`edit-secondary-${role.value}`}
                      checked={formData.secondary_roles.includes(role.value)}
                      onCheckedChange={() => handleSecondaryRoleToggle(role.value)}
                    />
                    <Label
                      htmlFor={`edit-secondary-${role.value}`}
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

            {/* Password Change Toggle */}
            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
              <div className="space-y-0.5">
                <Label htmlFor="change_password" className="text-sm font-medium">
                  Change Password
                </Label>
                <p className="text-xs text-muted-foreground">
                  Enable to set a new password
                </p>
              </div>
              <Switch
                id="change_password"
                checked={showPassword}
                onCheckedChange={(checked) => {
                  setShowPassword(checked);
                  if (!checked) {
                    setFormData({ ...formData, password: "" });
                    setConfirmPassword("");
                  }
                }}
              />
            </div>

            {showPassword && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="edit_password">New Password *</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="edit_password"
                      type="text"
                      placeholder="Enter new password"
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
                  <Label htmlFor="edit_confirmPassword">Confirm Password *</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="edit_confirmPassword"
                      type="text"
                      placeholder="Confirm new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={`pl-10 ${errors.confirmPassword ? "border-destructive" : ""}`}
                    />
                  </div>
                  {errors.confirmPassword && (
                    <p className="text-xs text-destructive">{errors.confirmPassword}</p>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Contact Information Section */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Phone className="w-4 h-4" />
              Contact Information
            </h3>

            <div className="space-y-2">
              <Label htmlFor="edit_phone">Phone Number (Optional)</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="edit_phone"
                  type="tel"
                  placeholder="+1 (555) 000-0000"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit_persona">Persona *</Label>
              <Input
                id="edit_persona"
                type="text"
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

          {/* Account Status Section */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <ToggleLeft className="w-4 h-4" />
              Account Status
            </h3>

            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
              <div className="space-y-0.5">
                <Label htmlFor="edit_is_active" className="text-sm font-medium">
                  Account Active
                </Label>
                <p className="text-xs text-muted-foreground">
                  User can log in when active
                </p>
              </div>
              <Switch
                id="edit_is_active"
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
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
