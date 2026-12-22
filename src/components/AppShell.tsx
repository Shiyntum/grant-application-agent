// src/components/AppShell.tsx
import React, { useState } from 'react';
import {
  Bell,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Database,
  FilePenLine,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import { getLocalizedRoleName } from '../lib/permissions';
import type { AppRoute, GrantOpportunity, NgoProfile } from '../types';

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  ngoProfile: NgoProfile;
  grants: GrantOpportunity[];
  submittedCount: number;
  draftsCount: number;
  onOpenCreateTenant: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  onNavigate,
  grants,
  submittedCount,
  draftsCount,
  onOpenCreateTenant,
  children,
}) => {
  const { language, setLanguage, t } = useLanguage();
  const { user, availableUsers, switchUser, signOut } = useAuth();
  const { tenants, activeTenant, currentRole, switchTenant } = useTenant();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [tenantMenuOpen, setTenantMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [logoClicks, setLogoClicks] = useState(0);

  // Full Navigation List including AI Generator 2 & Template Auto-Fill
  const navItems: {
    id: AppRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: t('navDashboard'), icon: LayoutDashboard },
    { id: 'matchmaker', label: t('navMatchmaker'), icon: Search },
    { id: 'generator', label: t('navGenerator'), icon: FilePenLine },
    { id: 'generator2', label: 'Full Grant Writer (20-Page)', icon: Sparkles },
    { id: 'template-fill', label: 'Template Auto-Fill', icon: FileSpreadsheet },
    { id: 'tracker', label: 'Grant Tracker', icon: CheckSquare },
    { id: 'database', label: t('navDatabase'), icon: Database },
    { id: 'team', label: t('navTeam'), icon: Users },
    { id: 'settings', label: t('navSettings'), icon: Settings },
  ];

  const urgentGrants = (grants || []).filter((g) => g.daysLeft <= 60).slice(0, 3);

  const handleNavClick = (route: AppRoute) => {
    onNavigate(route);
    setDrawerOpen(false);
  };

  const handleLogoClick = () => {
    const nextCount = logoClicks + 1;
    if (nextCount >= 5) {
      setLogoClicks(0);
      onNavigate('admin');
    } else {
      setLogoClicks(nextCount);
    }
  };

  const renderBreadcrumb = () => {
    if (activeRoute === 'autofill') {
      return (
        <div className="flex items-center gap-2 text-[13px] text-on-surface-variant dark:text-slate-300 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('generator')}
            className="hover:text-on-surface dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t('navGenerator')}
          </button>
          <ChevronRight className="w-4 h-4 text-outline shrink-0" />
          <span className="text-on-surface dark:text-white font-medium truncate">
            {t('navAutoFill')}
          </span>
        </div>
      );
    }

    if (activeRoute === 'generator2') {
      return (
        <div className="flex items-center gap-2 text-[13px] text-on-surface-variant dark:text-slate-300 min-w-0">
          <span className="text-on-surface dark:text-white font-medium whitespace-nowrap">
            Full Grant Writer (20-Page Suite)
          </span>
        </div>
      );
    }

    if (activeRoute === 'admin') {
      return (
        <div className="flex items-center gap-2 text-[13px] text-amber-500 font-semibold min-w-0">
          <span>Superadmin Cockpit</span>
        </div>
      );
    }

    if (activeRoute === 'tracker') {
      return (
        <div className="flex items-center gap-2 text-[13px] text-on-surface-variant dark:text-slate-300 min-w-0">
          <span className="truncate max-w-[160px] hidden sm:inline">
            {activeTenant.name}
          </span>
          <ChevronRight className="w-4 h-4 text-outline shrink-0 hidden sm:inline" />
          <span className="text-on-surface dark:text-white font-medium whitespace-nowrap">
            Grant Tracker
          </span>
        </div>
      );
    }

    const currentItem = navItems.find((i) => i.id === activeRoute);
    return (
      <div className="flex items-center gap-2 text-[13px] text-on-surface-variant dark:text-slate-300 min-w-0">
        <span className="truncate max-w-[160px] hidden sm:inline">
          {activeTenant.name}
        </span>
        <ChevronRight className="w-4 h-4 text-outline shrink-0 hidden sm:inline" />
        <span className="text-on-surface dark:text-white font-medium whitespace-nowrap">
          {currentItem?.label ?? t('navDashboard')}
        </span>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-background dark:bg-slate-950 text-on-background dark:text-slate-100">
      {drawerOpen && (
        <div
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 bg-on-surface/30 z-40 lg:hidden"
        />
      )}

      {/* Persistent Left Navigation Sidebar */}
      <aside
        className={`fixed top-0 left-0 z-50 lg:sticky lg:z-20 h-screen w-[248px] shrink-0 bg-surface-container-lowest dark:bg-slate-900 border-r border-outline-variant dark:border-slate-800 flex flex-col px-3 py-4 gap-1 transition-transform duration-200 ease-out no-print ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between px-3 py-2 mb-2">
          <button
            type="button"
            onClick={handleLogoClick}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none rounded-lg cursor-pointer select-none"
            title="GrantFlow AI"
          >
            <div className="w-8 h-8 rounded-lg bg-primary-container flex items-center justify-center text-on-primary shrink-0 transition-transform active:scale-90">
              <FilePenLine className="w-[18px] h-[18px]" />
            </div>
            <span className="font-display text-[16px] font-bold tracking-tight text-on-surface dark:text-white whitespace-nowrap">
              {t('brand')}
            </span>
          </button>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setDrawerOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Multi-Tenant Organization Switcher */}
        <div className="relative px-1.5 mb-3">
          <button
            type="button"
            onClick={() => setTenantMenuOpen((prev) => !prev)}
            className="w-full p-2.5 rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low/70 dark:bg-slate-800/70 hover:border-primary/50 flex items-center justify-between gap-2 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-primary-fixed dark:bg-indigo-950 text-on-primary-fixed-variant dark:text-indigo-200 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-on-surface dark:text-white truncate">
                  {activeTenant.name}
                </p>
                <p className="text-[11px] text-on-surface-variant dark:text-slate-400 truncate">
                  {activeTenant.plan}
                </p>
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-on-surface-variant shrink-0" />
          </button>

          {tenantMenuOpen && (
            <div className="absolute left-1.5 right-1.5 top-[calc(100%+6px)] z-50 rounded-xl bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700 shadow-lg p-1.5 space-y-1">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant dark:text-slate-400">
                {t('switchOrganization')}
              </p>
              {(tenants || []).map((tenant) => {
                const selected = tenant.id === activeTenant.id;
                return (
                  <button
                    key={tenant.id}
                    type="button"
                    onClick={() => {
                      switchTenant(tenant.id);
                      setTenantMenuOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-primary-fixed/60 dark:bg-indigo-950/70 text-primary dark:text-indigo-200'
                        : 'hover:bg-surface-container-low dark:hover:bg-slate-800 text-on-surface dark:text-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold truncate">{tenant.name}</p>
                      <p className="text-[11px] text-on-surface-variant dark:text-slate-400 truncate">
                        {tenant.plan} · {tenant.primaryLanguage.toUpperCase()}
                      </p>
                    </div>
                    {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
              <div className="pt-1 border-t border-outline-variant/60 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setTenantMenuOpen(false);
                    onOpenCreateTenant();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-[12px] font-semibold text-primary dark:text-indigo-300 hover:bg-surface-container-low dark:hover:bg-slate-800 flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('createOrganization')}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-3 pb-1.5">
          <span className="text-[11px] font-semibold tracking-wider text-on-surface-variant dark:text-slate-400">
            {t('workspaceSection')}
          </span>
        </div>

        {/* Sidebar Nav */}
        <nav aria-label="Main Navigation" className="flex-1 flex flex-col gap-1 overflow-y-auto">
          {(navItems || []).map((item) => {
            const Icon = item.icon;
            const isActive =
              activeRoute === item.id ||
              (item.id === 'generator' && activeRoute === 'autofill');
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[14px] transition-colors duration-150 whitespace-nowrap shrink-0 text-left ${
                  isActive
                    ? 'bg-surface-container-low dark:bg-indigo-950/60 text-primary dark:text-indigo-300 font-semibold'
                    : 'text-on-surface-variant dark:text-slate-300 font-medium hover:bg-surface-container-low dark:hover:bg-slate-800 hover:text-on-surface dark:hover:text-white'
                }`}
              >
                <Icon className="w-[19px] h-[19px] shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Pipeline Summary Footer */}
        <div className="mt-auto pt-4 border-t border-outline-variant/60 dark:border-slate-800 px-1.5 space-y-3">
          <div className="p-3 rounded-xl bg-surface-container-low dark:bg-slate-800/70 border border-outline-variant/70 dark:border-slate-700">
            <p className="text-[12px] font-semibold text-on-surface dark:text-white">
              {t('pipelineSummary')}
            </p>
            <p className="text-[12px] text-on-surface-variant dark:text-slate-300 mt-1 tabular-nums">
              {urgentGrants.length} {t('priorityDeadlines')} · {draftsCount}{' '}
              {t('draftsLabel')} · {submittedCount} {t('submittedLabel')}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TopAppBar */}
        <header className="sticky top-0 z-30 bg-surface-container-lowest dark:bg-slate-900 border-b border-outline-variant dark:border-slate-800 w-full no-print">
          <div className="flex justify-between items-center w-full px-4 sm:px-6 lg:px-8 h-16 gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Toggle navigation menu"
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-on-surface-variant hover:bg-surface-container-low dark:hover:bg-slate-800 hover:text-on-surface"
              >
                <Menu className="w-5 h-5" />
              </button>
              {renderBreadcrumb()}
            </div>

            <div className="flex items-center gap-2.5 shrink-0 relative">
              <div
                role="group"
                aria-label="Interface Language"
                className="inline-flex items-center rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low/60 dark:bg-slate-800 p-0.5"
              >
                <Globe className="w-3.5 h-3.5 text-on-surface-variant dark:text-slate-400 ml-2 mr-1 hidden sm:block" />
                {(['en', 'fr'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold uppercase transition-colors ${
                      language === lang
                        ? 'bg-primary-container text-on-primary shadow-sm'
                        : 'text-on-surface-variant dark:text-slate-300 hover:text-on-surface dark:hover:text-white'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setUserMenuOpen(false);
                }}
                className="relative p-2 rounded-lg text-on-surface-variant dark:text-slate-300 hover:bg-surface-container-low dark:hover:bg-slate-800 hover:text-on-surface dark:hover:text-white transition-colors"
              >
                <Bell className="w-5 h-5" />
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 top-12 w-80 rounded-xl bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700 shadow-lg p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-semibold text-on-surface dark:text-white">
                      {t('notificationsTitle')}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[12px] text-primary dark:text-indigo-300 hover:underline"
                    >
                      {t('close')}
                    </button>
                  </div>
                  <div className="divide-y divide-outline-variant/60 dark:divide-slate-800">
                    {(urgentGrants || []).map((grant) => (
                      <button
                        key={grant.id}
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          onNavigate('matchmaker');
                        }}
                        className="w-full py-2.5 text-left flex items-start gap-2.5 hover:bg-surface-container-low/60 dark:hover:bg-slate-800/60 rounded-lg px-2 transition-colors"
                      >
                        <CalendarClock className="w-4 h-4 text-primary dark:text-indigo-300 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-on-surface dark:text-white truncate">
                            {grant.title}
                          </p>
                          <p className="text-[12px] text-on-surface-variant dark:text-slate-400 tabular-nums">
                            {grant.deadline} · {grant.daysLeft} {t('daysLeft')}
                          </p>
                        </div>
                      </button>
                    ))}
                    {submittedCount > 0 && (
                      <div className="py-2.5 px-2 flex items-center gap-2 text-[12px] text-secondary dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          {submittedCount} {t('submittedLabel')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {user && (
                <div className="relative pl-2 border-l border-outline-variant dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen((prev) => !prev);
                      setNotificationsOpen(false);
                    }}
                    className="flex items-center gap-2.5 rounded-lg py-1 px-1.5 hover:bg-surface-container-low dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className="w-8 h-8 rounded-full bg-primary-fixed dark:bg-indigo-900 text-on-primary-fixed-variant dark:text-indigo-200 flex items-center justify-center text-[12px] font-semibold">
                      {user.initials}
                    </div>
                    <div className="hidden md:block text-left">
                      <p className="text-[12px] font-semibold text-on-surface dark:text-white leading-none">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-on-surface-variant dark:text-slate-400 mt-0.5">
                        {getLocalizedRoleName(currentRole, language)}
                      </p>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant hidden md:block" />
                  </button>

                  {userMenuOpen && (
                    <div className="absolute right-0 top-12 w-64 rounded-xl bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700 shadow-lg p-2 z-50 space-y-1">
                      <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant dark:text-slate-400">
                        {t('switchAccount')}
                      </p>
                      {(availableUsers || []).map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            switchUser(u.id);
                            setUserMenuOpen(false);
                          }}
                          className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 text-[12px] ${
                            u.id === user.id
                              ? 'bg-primary-fixed/60 dark:bg-indigo-950/70 text-primary dark:text-indigo-200 font-semibold'
                              : 'hover:bg-surface-container-low dark:hover:bg-slate-800 text-on-surface dark:text-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate">{u.name}</p>
                            <p className="text-[11px] text-on-surface-variant dark:text-slate-400 truncate">
                              {u.email}
                            </p>
                          </div>
                          {u.id === user.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      ))}
                      <div className="pt-1 border-t border-outline-variant/60 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            signOut();
                          }}
                          className="w-full px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-error hover:bg-error-container/30 flex items-center gap-2"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>{t('signOut')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
};