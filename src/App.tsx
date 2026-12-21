// src/App.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Globe,
  Sparkles,
  X,
} from 'lucide-react';
import { AppShell } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { GrantMatchmakerView, type GrantPathway } from './components/GrantMatchmakerView';
import { AiGeneratorView } from './components/AiGeneratorView';
import { AiGeneratorView2 } from './components/AiGeneratorView2';
import { AutoFillView } from './components/AutoFillView';
import { TemplateFillView } from './components/TemplateFillView';
import { NgoDatabaseView } from './components/NgoDatabaseView';
import { TeamBillingView } from './components/TeamBillingView';
import { SettingsView } from './components/SettingsView';
import { PreFillModal } from './components/PreFillModal';
import { AdminConsoleView } from './components/AdminConsoleView';
import { GrantTrackerView } from './components/GrantTrackerView';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { TenantProvider } from './context/TenantContext';
import {
  buildProposalFromGrant,
  createBlankTenantBundle,
} from './data/initialData';
import { getPermissionsForRole } from './lib/permissions';
import {
  clearSaasStore,
  getAvailableDemoUsers,
  loadSaasStore,
  saveSaasStore,
  type SaasPersistedStore,
} from './services/tenantStorageService';
import type {
  AppRoute,
  AuthUser,
  AutoFillSession,
  GrantOpportunity,
  GrantProposal,
  LanguageCode,
  NgoProfile,
  Tenant,
  TenantPlan,
  TenantWorkspaceData,
  UserRole,
  WorkspaceSettings,
} from './types';

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function App() {
  const [store, setStore] = useState<SaasPersistedStore>(loadSaasStore);
  const [customUsers, setCustomUsers] = useState<AuthUser[]>([]);
  const [activeRoute, setActiveRoute] = useState<AppRoute>('matchmaker');
  const [preFillModalOpen, setPreFillModalOpen] = useState(false);
  const [createTenantOpen, setCreateTenantOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  // Create Tenant modal state
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgRegion, setNewOrgRegion] = useState('');
  const [newOrgLang, setNewOrgLang] = useState<LanguageCode>('en');
  const [newOrgPlan, setNewOrgPlan] = useState<TenantPlan>('Growth NGO');

  // Sign-in form state
  const [loginName, setLoginName] = useState('Jordan Davis');
  const [loginEmail, setLoginEmail] = useState('jordan@cleanwatercollective.org');

  useEffect(() => {
    saveSaasStore(store);
  }, [store]);

  const availableUsers = useMemo(
    () => [...getAvailableDemoUsers(), ...customUsers],
    [customUsers],
  );

  const currentUser = useMemo(
    () => availableUsers.find((u) => u.id === store.currentUserId) ?? null,
    [availableUsers, store.currentUserId],
  );

  const activeTenant = useMemo(
    () =>
      store.tenants.find((t) => t.id === store.activeTenantId) ?? store.tenants[0],
    [store.tenants, store.activeTenantId],
  );

  const activeWorkspace = store.workspaces[activeTenant.id];

  const currentRole: UserRole = useMemo(() => {
    if (!currentUser) return 'Reviewer';
    const match = activeWorkspace.members.find(
      (m) =>
        m.userId === currentUser.id ||
        m.email.toLowerCase() === currentUser.email.toLowerCase(),
    );
    return match?.role ?? 'Grant Manager';
  }, [activeWorkspace.members, currentUser]);

  const permissions = useMemo(
    () => getPermissionsForRole(currentRole),
    [currentRole],
  );

  useEffect(() => {
    const root = document.documentElement;
    if (activeWorkspace.settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [activeWorkspace.settings.darkMode]);

  const showToast = (message: string, isError = false) => {
    setToast({ message, isError });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  };

  const updateActiveWorkspace = (
    updater: (prev: TenantWorkspaceData) => TenantWorkspaceData,
  ) => {
    setStore((prev) => {
      const current = prev.workspaces[activeTenant.id];
      if (!current) return prev;
      return {
        ...prev,
        workspaces: {
          ...prev.workspaces,
          [activeTenant.id]: updater(current),
        },
      };
    });
  };

  const handleSwitchTenant = (tenantId: string) => {
    const target = store.tenants.find((t) => t.id === tenantId);
    if (!target) return;
    setStore((prev) => ({
      ...prev,
      activeTenantId: tenantId,
      language: target.primaryLanguage,
    }));
    showToast(`Switched workspace to ${target.name}.`);
  };

  const handleCreateTenant = (params: {
    name: string;
    region: string;
    primaryLanguage: LanguageCode;
    plan: TenantPlan;
    taxId?: string;
  }): Tenant => {
    const owner: AuthUser = currentUser ?? availableUsers[0];
    const { tenant, workspace } = createBlankTenantBundle({
      ...params,
      owner,
    });
    setStore((prev) => ({
      ...prev,
      tenants: [...prev.tenants, tenant],
      workspaces: {
        ...prev.workspaces,
        [tenant.id]: workspace,
      },
      activeTenantId: tenant.id,
      language: tenant.primaryLanguage,
    }));
    setActiveRoute('dashboard');
    showToast(`Created organization tenant "${tenant.name}".`);
    return tenant;
  };

  const handleInviteMember = (params: {
    name: string;
    email: string;
    role: UserRole;
  }) => {
    updateActiveWorkspace((prev) => ({
      ...prev,
      members: [
        ...prev.members,
        {
          id: `mem-${Date.now()}`,
          name: params.name,
          email: params.email,
          initials: computeInitials(params.name),
          role: params.role,
          status: 'Invited',
          joinedAt: 'Just now',
        },
      ],
    }));
  };

  const handleUpdateMemberRole = (memberId: string, role: UserRole) => {
    updateActiveWorkspace((prev) => ({
      ...prev,
      members: (prev.members || []).map((m) =>
        m.id === memberId ? { ...m, role } : m,
      ),
    }));
  };

  const handleRemoveMember = (memberId: string) => {
    updateActiveWorkspace((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== memberId),
    }));
  };

  const handleUpgradePlan = (plan: TenantPlan) => {
    const quotas: Record<TenantPlan, Tenant['usage']> = {
      Starter: {
        ...activeTenant.usage,
        aiGenerationsLimit: 25,
        vaultStorageLimitMb: 500,
        seatsLimit: 3,
      },
      'Growth NGO': {
        ...activeTenant.usage,
        aiGenerationsLimit: 100,
        vaultStorageLimitMb: 2048,
        seatsLimit: 10,
      },
      'Enterprise Consortium': {
        ...activeTenant.usage,
        aiGenerationsLimit: 500,
        vaultStorageLimitMb: 10240,
        seatsLimit: 25,
      },
    };
    setStore((prev) => ({
      ...prev,
      tenants: (prev.tenants || []).map((t) =>
        t.id === activeTenant.id ? { ...t, plan, usage: quotas[plan] } : t,
      ),
    }));
  };

  const handleIncrementAiUsage = (storageDeltaMb = 0) => {
    setStore((prev) => ({
      ...prev,
      tenants: (prev.tenants || []).map((t) =>
        t.id === activeTenant.id
          ? {
              ...t,
              usage: {
                ...t.usage,
                aiGenerationsUsed: t.usage.aiGenerationsUsed + 1,
                vaultStorageUsedMb: Number(
                  (t.usage.vaultStorageUsedMb + storageDeltaMb).toFixed(2),
                ),
              },
            }
          : t,
      ),
    }));
  };

  const handleResetAllWorkspaces = () => {
    const fresh = clearSaasStore();
    setStore(fresh);
    showToast('Restored multi-tenant SaaS baseline.');
  };

  const syncGrantToWorkspace = (
    grant: GrantOpportunity,
    pathway: GrantPathway,
  ) => {
    const nextProposal = buildProposalFromGrant(grant, activeWorkspace.ngoProfile);
    const formattedAmount = `$${(Number(grant.amount) || 0).toLocaleString()}`;

    try {
      const guidelinesDraft = `FUNDER: ${grant.funder}
FUNDING AMOUNT: Up to ${formattedAmount} USD
DEADLINE: ${grant.deadline || 'Open'}
PRIORITY DOMAIN: ${grant.focusArea || grant.category || 'Community Health & Development'}
CRITERIA & INSTRUCTIONS:
${grant.rfpPrompt || grant.summary || 'Adhere strictly to all character/word limits and ground answers in local verified impact.'}`;

      const seedNarrative =
        nextProposal.executiveSummary ||
        grant.description ||
        grant.summary ||
        `Comprehensive implementation for ${grant.title} addressing key community benchmarks. Budget request: ${formattedAmount} USD.`;

      if (pathway === 'generator') {
        localStorage.setItem('draft_funder_rfp_agent', guidelinesDraft);
        localStorage.setItem('draft_seed_brief_agent', seedNarrative);
      }
      if (pathway !== 'template-fill' && !localStorage.getItem('draft_comprehensive_idea_agent')) {
        localStorage.setItem('draft_comprehensive_idea_agent', seedNarrative);
      }
    } catch (e) {
      console.warn('Failed to pre-seed generator storage:', e);
    }

    updateActiveWorkspace((prev) => ({
      ...prev,
      grantPrompt: grant.rfpPrompt || grant.summary,
      activeProposal: nextProposal,
      chatMessages: [
        {
          id: `msg-init-${Date.now()}`,
          role: 'assistant',
          content: `Loaded "${grant.title}" (${grant.funder}, ${formattedAmount}). Grant Form Agent, Template Auto-Fill, Full 20-Page Writer & Portal Co-Pilot ready.`,
          timestamp: 'Just now',
        },
      ],
      autoFillSession: {
        ...prev.autoFillSession,
        formUrl: grant.portalUrl,
        portalName: `${grant.funder} — ${grant.title}`,
        confirmationCode: undefined,
        submittedAt: undefined,
        officerPreFillReady: pathway === 'prefill-modal',
        fields: (prev.autoFillSession.fields || []).map((f) => {
          if (f.id === 'projectTitle') return { ...f, value: grant.title };
          if (f.id === 'requestedAmount') return { ...f, value: formattedAmount };
          if (f.id === 'executiveSummary') {
            return {
              ...f,
              value: nextProposal.executiveSummary
                .split(/\s+/)
                .slice(0, 190)
                .join(' '),
            };
          }
          return f;
        }),
      },
    }));
  };

  const handleApplyGrant = (
    grant: GrantOpportunity,
    pathway: GrantPathway = 'generator',
  ) => {
    syncGrantToWorkspace(grant, pathway);

    switch (pathway) {
      case 'template-fill':
        setActiveRoute('template-fill');
        showToast(`Loaded "${grant.title}" into Template Auto-Fill Engine.`);
        break;
      case 'generator2':
        setActiveRoute('generator2');
        showToast(`Loaded "${grant.title}" into Full 20-Page Grant Writer.`);
        break;
      case 'autofill':
        setActiveRoute('autofill');
        showToast(`Loaded "${grant.title}" into Online Form Auto-Fill.`);
        break;
      case 'prefill-modal':
        setPreFillModalOpen(true);
        showToast(`Portal Co-Pilot pre-fill cards ready for "${grant.title}".`);
        break;
      case 'generator':
      default:
        setActiveRoute('generator');
        showToast(`Loaded "${grant.title}" into Grant Application Agent.`);
        break;
    }
  };

  const handleAutoFillGrant = (
    grant: GrantOpportunity,
    openCoPilotModal = false,
  ) => {
    handleApplyGrant(grant, openCoPilotModal ? 'prefill-modal' : 'autofill');
  };

  const handleSaveProposal = (proposal: GrantProposal) => {
    updateActiveWorkspace((prev) => {
      const exists = prev.savedProposals.some((p) => p.id === proposal.id);
      return {
        ...prev,
        savedProposals: exists
          ? (prev.savedProposals || []).map((p) => (p.id === proposal.id ? proposal : p))
          : [proposal, ...prev.savedProposals],
      };
    });
    showToast('Saved proposal draft to tenant workspace.');
  };

  const handleSaveNgoProfile = (updated: NgoProfile) => {
    updateActiveWorkspace((prev) => ({
      ...prev,
      ngoProfile: updated,
      orgProfileText: prev.settings.autoSyncDatabase
        ? updated.missionNarrative
        : prev.orgProfileText,
      autoFillSession: {
        ...prev.autoFillSession,
        fields: (prev.autoFillSession.fields || []).map((f) => {
          if (f.id === 'legalName') return { ...f, value: updated.legalName };
          if (f.id === 'einStatus')
            return { ...f, value: `${updated.ein} • ${updated.taxStatus}` };
          if (f.id === 'ueiNumber') return { ...f, value: updated.ueiNumber };
          return f;
        }),
      },
    }));
    setStore((prev) => ({
      ...prev,
      tenants: (prev.tenants || []).map((t) =>
        t.id === activeTenant.id ? { ...t, name: updated.legalName } : t,
      ),
    }));
  };

  const handleSubmitApplication = (completed: AutoFillSession) => {
    updateActiveWorkspace((prev) => ({
      ...prev,
      autoFillSession: completed,
      submissions: [completed, ...prev.submissions],
      activeProposal: { ...prev.activeProposal, status: 'Submitted' },
    }));
  };

  const handleConfirmModalLaunch = (confirmationCode: string) => {
    const completed: AutoFillSession = {
      ...activeWorkspace.autoFillSession,
      submittedAt: new Date().toISOString(),
      confirmationCode,
      officerPreFillReady: false,
    };
    handleSubmitApplication(completed);
  };

  const submitCreateTenantForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) {
      showToast('Please enter an organization name.', true);
      return;
    }
    handleCreateTenant({
      name: newOrgName.trim(),
      region: newOrgRegion.trim() || 'Global',
      primaryLanguage: newOrgLang,
      plan: newOrgPlan,
    });
    setNewOrgName('');
    setNewOrgRegion('');
    setCreateTenantOpen(false);
  };

  const handleSignInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const existing = availableUsers.find(
      (u) => u.email.toLowerCase() === loginEmail.trim().toLowerCase(),
    );
    if (existing) {
      setStore((prev) => ({ ...prev, currentUserId: existing.id }));
      return;
    }
    const created: AuthUser = {
      id: `user-${Date.now()}`,
      name: loginName.trim() || 'Grant Officer',
      email: loginEmail.trim() || 'officer@ngo.org',
      initials: computeInitials(loginName || 'GO'),
    };
    setCustomUsers((prev) => [...prev, created]);
    setStore((prev) => ({ ...prev, currentUserId: created.id }));
  };

  return (
    <LanguageProvider
      language={store.language}
      onChangeLanguage={(lang) =>
        setStore((prev) => ({ ...prev, language: lang }))
      }
    >
      <AuthProvider
        value={{
          user: currentUser,
          availableUsers,
          switchUser: (userId) =>
            setStore((prev) => ({ ...prev, currentUserId: userId })),
          signInDemo: (name, email) => {
            const created: AuthUser = {
              id: `user-${Date.now()}`,
              name,
              email,
              initials: computeInitials(name),
            };
            setCustomUsers((prev) => [...prev, created]);
            setStore((prev) => ({ ...prev, currentUserId: created.id }));
          },
          signOut: () =>
            setStore((prev) => ({ ...prev, currentUserId: null })),
        }}
      >
        <TenantProvider
          value={{
            tenants: store.tenants,
            activeTenant,
            activeWorkspace,
            currentRole,
            permissions,
            switchTenant: handleSwitchTenant,
            createTenant: handleCreateTenant,
            updateActiveWorkspace,
            inviteMember: handleInviteMember,
            updateMemberRole: handleUpdateMemberRole,
            removeMember: handleRemoveMember,
            upgradePlan: handleUpgradePlan,
            incrementAiUsage: handleIncrementAiUsage,
            resetAllWorkspaces: handleResetAllWorkspaces,
          }}
        >
          {!currentUser ? (
            <div className="min-h-screen bg-background dark:bg-slate-950 flex items-center justify-center p-6">
              <div className="w-full max-w-md bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-2xl p-8 shadow-xl space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary-container text-on-primary flex items-center justify-center">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h1 className="font-display text-[20px] font-bold text-on-surface dark:text-white">
                      GrantFlow AI SaaS
                    </h1>
                    <p className="text-[13px] text-on-surface-variant dark:text-slate-400">
                      Multi-Tenant Nonprofit Grant Platform
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSignInSubmit} className="space-y-4">
                  <div>
                    <label className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={loginName}
                      onChange={(e) => setLoginName(e.target.value)}
                      className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2.5 text-[14px] text-on-surface dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1">
                      Work Email
                    </label>
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2.5 text-[14px] text-on-surface dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-primary-container text-on-primary text-[14px] font-semibold hover:bg-primary transition-colors cursor-pointer"
                  >
                    Sign In to Organization Workspace
                  </button>
                </form>

                <div className="pt-3 border-t border-outline-variant/70 dark:border-slate-800 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant dark:text-slate-400">
                    Quick Demo Accounts
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {(availableUsers || []).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          setStore((prev) => ({ ...prev, currentUserId: u.id }))
                        }
                        className="px-3 py-2 rounded-lg border border-outline-variant dark:border-slate-700 hover:border-primary/50 text-left flex items-center justify-between text-[12px] cursor-pointer"
                      >
                        <span className="font-semibold text-on-surface dark:text-white">
                          {u.name}
                        </span>
                        <span className="text-on-surface-variant dark:text-slate-400">
                          {u.email}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <AppShell
              activeRoute={activeRoute}
              onNavigate={setActiveRoute}
              ngoProfile={activeWorkspace.ngoProfile}
              grants={activeWorkspace.grants}
              submittedCount={activeWorkspace.submissions.length}
              draftsCount={activeWorkspace.savedProposals.length}
              onOpenCreateTenant={() => setCreateTenantOpen(true)}
            >
              {activeRoute === 'dashboard' && (
                <DashboardView
                  ngoProfile={activeWorkspace.ngoProfile}
                  grants={activeWorkspace.grants}
                  activeProposal={activeWorkspace.activeProposal}
                  savedProposals={activeWorkspace.savedProposals}
                  submissions={activeWorkspace.submissions}
                  onNavigate={setActiveRoute}
                  onSelectGrantForGenerator={handleApplyGrant}
                  onLoadProposal={(prop) => {
                    updateActiveWorkspace((prev) => ({
                      ...prev,
                      activeProposal: prop,
                    }));
                    setActiveRoute('generator');
                  }}
                />
              )}

              {activeRoute === 'matchmaker' && (
                <GrantMatchmakerView
                  grants={activeWorkspace.grants}
                  ngoProfile={activeWorkspace.ngoProfile}
                  onApplyGrant={handleApplyGrant}
                  onAutoFillGrant={handleAutoFillGrant}
                  onAddDiscoveredGrants={(newGrants) =>
                    updateActiveWorkspace((prev) => ({
                      ...prev,
                      grants: [...newGrants, ...prev.grants],
                    }))
                  }
                  onUpdateGrant={(updated) =>
                    updateActiveWorkspace((prev) => ({
                      ...prev,
                      grants: (prev.grants || []).map((g) =>
                        g.id === updated.id ? updated : g,
                      ),
                    }))
                  }
                  onDeleteGrant={(grantId) =>
                    updateActiveWorkspace((prev) => ({
                      ...prev,
                      grants: (prev.grants || []).filter((g) => g.id !== grantId),
                    }))
                  }
                  onNotify={showToast}
                />
              )}

              {activeRoute === 'generator' && (
                <AiGeneratorView
                  ngoProfile={activeWorkspace.ngoProfile}
                  orgProfileText={activeWorkspace.orgProfileText}
                  grantPrompt={activeWorkspace.grantPrompt}
                  onChangeGrantPrompt={(val) =>
                    updateActiveWorkspace((prev) => ({ ...prev, grantPrompt: val }))
                  }
                  proposal={activeWorkspace.activeProposal}
                  onUpdateProposal={(proposal) =>
                    updateActiveWorkspace((prev) => ({
                      ...prev,
                      activeProposal: proposal,
                    }))
                  }
                  onSaveProposal={handleSaveProposal}
                  settings={activeWorkspace.settings}
                  onNotify={showToast}
                />
              )}

              {activeRoute === 'generator2' && (
                <AiGeneratorView2
                  ngoProfile={activeWorkspace.ngoProfile}
                  orgProfileText={activeWorkspace.orgProfileText}
                  onNotify={showToast}
                />
              )}

              {activeRoute === 'template-fill' && (
                <TemplateFillView
                  ngoProfile={activeWorkspace.ngoProfile}
                  orgProfileText={activeWorkspace.orgProfileText}
                  onNotify={showToast}
                />
              )}

              {activeRoute === 'autofill' && (
                <AutoFillView
                  session={activeWorkspace.autoFillSession}
                  ngoProfile={activeWorkspace.ngoProfile}
                  activeProposal={activeWorkspace.activeProposal}
                  onUpdateSession={(session) =>
                    updateActiveWorkspace((prev) => ({
                      ...prev,
                      autoFillSession: session,
                    }))
                  }
                  onSubmitApplication={handleSubmitApplication}
                  onNotify={showToast}
                />
              )}

              {activeRoute === 'database' && (
                <NgoDatabaseView
                  profile={activeWorkspace.ngoProfile}
                  onSaveProfile={handleSaveNgoProfile}
                  onNotify={showToast}
                />
              )}

              {activeRoute === 'team' && (
                <TeamBillingView
                  onNotify={showToast}
                  onOpenCreateTenant={() => setCreateTenantOpen(true)}
                />
              )}

              {activeRoute === 'admin' && <AdminConsoleView />}

              {activeRoute === 'tracker' && <GrantTrackerView />}

              {activeRoute === 'settings' && (
                <SettingsView
                  settings={activeWorkspace.settings}
                  ngoProfile={activeWorkspace.ngoProfile}
                  onUpdateSettings={(nextSettings: WorkspaceSettings) =>
                    updateActiveWorkspace((prev) => ({
                      ...prev,
                      settings: nextSettings,
                    }))
                  }
                  onUpdateNgoProfile={handleSaveNgoProfile}
                  onResetWorkspace={handleResetAllWorkspaces}
                  onNotify={showToast}
                />
              )}
            </AppShell>
          )}

          <PreFillModal
            isOpen={preFillModalOpen}
            onClose={() => setPreFillModalOpen(false)}
            session={activeWorkspace.autoFillSession}
            proposal={activeWorkspace.activeProposal}
            ngoProfile={activeWorkspace.ngoProfile}
            onOpenFullAutoFill={() => setActiveRoute('autofill')}
            onConfirmLaunch={handleConfirmModalLaunch}
            onNotify={showToast}
          />

          {/* Create Organization Tenant Modal */}
          {createTenantOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-[2px] no-print"
            >
              <div className="w-full max-w-lg bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden">
                <div className="px-6 py-4 bg-surface-container-low dark:bg-slate-800/80 border-b border-outline-variant dark:border-slate-700 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Building2 className="w-5 h-5 text-primary dark:text-indigo-300" />
                    <h2 className="font-display text-[17px] font-semibold text-on-surface dark:text-white">
                      {store.language === 'fr'
                        ? 'Créer une nouvelle organisation (Tenant)'
                        : 'Create New Organization Tenant'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateTenantOpen(false)}
                    className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={submitCreateTenantForm} className="p-6 space-y-4">
                  <div>
                    <label className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1">
                      {store.language === 'fr'
                        ? 'Nom de l’organisation / ONG'
                        : 'Organization Name'}
                    </label>
                    <input
                      type="text"
                      required
                      value={newOrgName}
                      onChange={(e) => setNewOrgName(e.target.value)}
                      placeholder="e.g. Sahel Solar Health Initiative"
                      className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] text-on-surface dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1">
                      {store.language === 'fr' ? 'Région d’intervention' : 'Service Region'}
                    </label>
                    <input
                      type="text"
                      value={newOrgRegion}
                      onChange={(e) => setNewOrgRegion(e.target.value)}
                      placeholder="e.g. West Africa & Europe"
                      className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] text-on-surface dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-primary" />
                        <span>
                          {store.language === 'fr' ? 'Langue principale' : 'Primary Language'}
                        </span>
                      </label>
                      <select
                        value={newOrgLang}
                        onChange={(e) => setNewOrgLang(e.target.value as LanguageCode)}
                        className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[13px] text-on-surface dark:text-white"
                      >
                        <option value="en">English</option>
                        <option value="fr">Français</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1">
                        SaaS Plan
                      </label>
                      <select
                        value={newOrgPlan}
                        onChange={(e) => setNewOrgPlan(e.target.value as TenantPlan)}
                        className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[13px] text-on-surface dark:text-white"
                      >
                        <option value="Starter">Starter</option>
                        <option value="Growth NGO">Growth NGO</option>
                        <option value="Enterprise Consortium">Enterprise Consortium</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCreateTenantOpen(false)}
                      className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-[13px] font-medium text-on-surface dark:text-white cursor-pointer"
                    >
                      {store.language === 'fr' ? 'Annuler' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors cursor-pointer"
                    >
                      {store.language === 'fr' ? 'Créer l’espace' : 'Create Workspace'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Toast Notification */}
          {toast && (
            <div
              role="status"
              className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg text-[13px] font-medium border no-print ${
                toast.isError
                  ? 'bg-error-container text-on-error-container border-error/30'
                  : 'bg-inverse-surface text-inverse-on-surface border-outline/40'
              }`}
            >
              {toast.isError ? (
                <AlertCircle className="w-[18px] h-[18px] shrink-0" />
              ) : (
                <CheckCircle2 className="w-[18px] h-[18px] text-secondary-fixed shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
          )}
        </TenantProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}