

import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { dialerApi } from "@/features/agent-calls/_lib/dialerApi";
import { useMe } from "@/hooks/useMe";
import { useExtraBrands, useSuperOwner } from "@/hooks/useBrandCatalog";
import { useBrandsWithAgents } from "@/hooks/useBrandsWithAgents";
import {
  agentSlugOf,
  getNavigationsForRole,
  type NavigationItem,
  type UserRole,
} from "@/lib/navigation";

type AuthUser = {
  id?: string;
  email: string;
  name: string;
  role: UserRole;
  slug?: string | null;
};

type AuthContextType = {
  user: AuthUser | undefined;
  isLoading: boolean;
  isError: boolean;
  hasAccess: boolean;
  navigations: NavigationItem[];
  hasRole: (role: UserRole | UserRole[]) => boolean;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data, isLoading, isError } = useMe();
  const user = data?.user;
  const { data: brandsWithAgents } = useBrandsWithAgents(user?.role);
  const extraBrands = useExtraBrands(Boolean(user));
  const { isSuperOwner } = useSuperOwner(user?.role === "admin");
  // Predictive dialer pilot: an agent sees "Predictive Dialer" in their own
  // menu only when the server says they have a dialer account.
  const ownAgentSlug = user?.role === "agent" ? agentSlugOf(user) : null;
  const { data: ownDialer } = useQuery({
    queryKey: ["dialer", "own-access", ownAgentSlug],
    queryFn: () => dialerApi.state(ownAgentSlug as string),
    enabled: Boolean(ownAgentSlug),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const agentHasDialer = Boolean(ownDialer && ownDialer.mode !== "off" && ownDialer.agentLinked);
  const navigations = user
    ? getNavigationsForRole(user, brandsWithAgents, { extraBrands, isSuperOwner, agentHasDialer })
    : [];

  const hasRole = (role: UserRole | UserRole[]) => {
    if (!user) return false;
    if (Array.isArray(role)) return role.includes(user.role);
    return user.role === role;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isError,
        hasAccess: Boolean(user),
        navigations,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
};
