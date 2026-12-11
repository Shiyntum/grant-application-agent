import React, { createContext, useContext } from 'react';
import type { RolePermissions } from '../lib/permissions';
import type {
  LanguageCode,
  Tenant,
  TenantPlan,
  TenantWorkspaceData,
  UserRole,
} from '../types';

interface TenantContextValue {
  tenants: Tenant[];
  activeTenant: Tenant;
  activeWorkspace: TenantWorkspaceData;
  currentRole: UserRole;
  permissions: RolePermissions;
  switchTenant: (tenantId: string) => void;
  createTenant: (params: {
    name: string;
    region: string;
    primaryLanguage: LanguageCode;
    plan: TenantPlan;
    taxId?: string;
  }) => Tenant;
  updateActiveWorkspace: (
    updater: (prev: TenantWorkspaceData) => TenantWorkspaceData,
  ) => void;
  inviteMember: (params: {
    name: string;
    email: string;
    role: UserRole;
  }) => void;
  updateMemberRole: (memberId: string, role: UserRole) => void;
  removeMember: (memberId: string) => void;
  upgradePlan: (plan: TenantPlan) => void;
  incrementAiUsage: (storageDeltaMb?: number) => void;
  resetAllWorkspaces: () => void;
}

const TenantContext = createContext<TenantContextValue | null>(null);

export const TenantProvider: React.FC<{
  value: TenantContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => {
  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
};

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) {
    throw new Error('useTenant must be used within TenantProvider');
  }
  return ctx;
}
