import {
  DEFAULT_SAAS_USERS,
  INITIAL_TENANTS,
  INITIAL_TENANT_WORKSPACES,
} from '../data/initialData';
import type {
  AuthUser,
  LanguageCode,
  Tenant,
  TenantWorkspaceData,
} from '../types';

const SAAS_STORAGE_KEY = 'grantflow_saas_v3';

export interface SaasPersistedStore {
  tenants: Tenant[];
  workspaces: Record<string, TenantWorkspaceData>;
  activeTenantId: string;
  currentUserId: string | null;
  language: LanguageCode;
}

export function loadSaasStore(): SaasPersistedStore {
  try {
    const raw = localStorage.getItem(SAAS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SaasPersistedStore;
      if (parsed.tenants?.length && parsed.workspaces?.[parsed.activeTenantId]) {
        return parsed;
      }
    }
  } catch {
    // Fallback cleanly to initial SaaS seed
  }
  return {
    tenants: INITIAL_TENANTS,
    workspaces: INITIAL_TENANT_WORKSPACES,
    activeTenantId: INITIAL_TENANTS[0].id,
    currentUserId: DEFAULT_SAAS_USERS[0].id,
    language: 'en',
  };
}

export function saveSaasStore(store: SaasPersistedStore): void {
  try {
    localStorage.setItem(SAAS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSaasStore(): SaasPersistedStore {
  localStorage.removeItem(SAAS_STORAGE_KEY);
  return {
    tenants: INITIAL_TENANTS,
    workspaces: INITIAL_TENANT_WORKSPACES,
    activeTenantId: INITIAL_TENANTS[0].id,
    currentUserId: DEFAULT_SAAS_USERS[0].id,
    language: 'en',
  };
}

export function getAvailableDemoUsers(): AuthUser[] {
  return [
    {
      id: 'user-admin',
      name: 'Lead Grant Officer',
      email: 'admin@organization.org',
      initials: 'GO',
    },
  ];
}

export function exportTenantBackupJson(
  tenant: Tenant,
  workspace: TenantWorkspaceData,
): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      schemaTarget: 'Neon PostgreSQL (db/neon-schema.sql)',
      tenant,
      workspace,
    },
    null,
    2,
  );
}
