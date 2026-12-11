import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Lock,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import { getLocalizedRoleName } from '../lib/permissions';
import { exportTenantBackupJson } from '../services/tenantStorageService';
import type { TenantPlan, UserRole } from '../types';

interface TeamBillingViewProps {
  onNotify: (message: string, isError?: boolean) => void;
  onOpenCreateTenant: () => void;
}

const ROLES: UserRole[] = ['Owner', 'Grant Manager', 'Program Director', 'Reviewer'];

const PLANS: {
  id: TenantPlan;
  price: string;
  aiLimit: number;
  storageLabel: string;
  seats: number;
  highlightEn: string;
  highlightFr: string;
}[] = [
  {
    id: 'Starter',
    price: '$0 / mo',
    aiLimit: 25,
    storageLabel: '500 MB',
    seats: 3,
    highlightEn: 'For emerging grassroots NGOs',
    highlightFr: 'Pour ONG émergentes',
  },
  {
    id: 'Growth NGO',
    price: '$79 / mo',
    aiLimit: 100,
    storageLabel: '2 GB',
    seats: 10,
    highlightEn: 'Multi-grant teams & portal auto-fill',
    highlightFr: 'Équipes multi-subventions & portails',
  },
  {
    id: 'Enterprise Consortium',
    price: '$249 / mo',
    aiLimit: 500,
    storageLabel: '10 GB',
    seats: 25,
    highlightEn: 'Bilingual coalitions & custom Neon RLS',
    highlightFr: 'Consortiums bilingues & RLS Neon dédié',
  },
];

export const TeamBillingView: React.FC<TeamBillingViewProps> = ({
  onNotify,
  onOpenCreateTenant,
}) => {
  const { language, t } = useLanguage();
  const {
    activeTenant,
    activeWorkspace,
    currentRole,
    permissions,
    inviteMember,
    updateMemberRole,
    removeMember,
    upgradePlan,
  } = useTenant();

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('Program Director');

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissions.canManageTeamAndBilling) {
      onNotify(
        language === 'fr'
          ? 'Seuls le Propriétaire et le Responsable Subventions peuvent inviter des membres.'
          : 'Only Owners and Grant Managers can invite team members.',
        true,
      );
      return;
    }
    if (!inviteName.trim() || !inviteEmail.trim()) {
      onNotify(
        language === 'fr'
          ? 'Veuillez saisir le nom et l’e-mail du collaborateur.'
          : 'Please enter both name and email.',
        true,
      );
      return;
    }
    if (activeWorkspace.members.length >= activeTenant.usage.seatsLimit) {
      onNotify(
        language === 'fr'
          ? 'Limite de membres atteinte pour ce forfait. Passez au forfait supérieur.'
          : 'Seat limit reached for current plan. Upgrade plan to invite more members.',
        true,
      );
      return;
    }
    inviteMember({
      name: inviteName.trim(),
      email: inviteEmail.trim(),
      role: inviteRole,
    });
    setInviteName('');
    setInviteEmail('');
    onNotify(
      language === 'fr'
        ? `Invitation envoyée à ${inviteName.trim()}.`
        : `Invited ${inviteName.trim()} to ${activeTenant.name}.`,
    );
  };

  const handleExportSnapshot = () => {
    const json = exportTenantBackupJson(activeTenant, activeWorkspace);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeTenant.slug}-neon-backup.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify(
      language === 'fr'
        ? 'Instantané multi-tenant exporté en JSON.'
        : 'Exported tenant workspace snapshot as JSON.',
    );
  };

  const aiPct = Math.min(
    100,
    Math.round(
      (activeTenant.usage.aiGenerationsUsed /
        Math.max(activeTenant.usage.aiGenerationsLimit, 1)) *
        100,
    ),
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[28px] leading-[36px] font-semibold tracking-tight text-on-surface dark:text-white">
              {t('teamTitle')}
            </h1>
            <span className="px-2.5 py-0.5 rounded-md bg-primary-fixed dark:bg-indigo-950 text-on-primary-fixed-variant dark:text-indigo-200 text-[12px] font-semibold">
              {activeTenant.plan}
            </span>
          </div>
          <p className="text-[14px] text-on-surface-variant dark:text-slate-300 mt-1">
            {t('teamSubtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportSnapshot}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white text-[13px] font-semibold hover:bg-surface-container-low dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-primary dark:text-indigo-300" />
            <span>{language === 'fr' ? 'Exporter JSON' : 'Export Tenant JSON'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreateTenant}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors shadow-sm whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t('createOrganization')}</span>
          </button>
        </div>
      </div>

      {/* Tenant Usage Quotas */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 space-y-2.5">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-medium text-on-surface-variant dark:text-slate-400">
              {t('aiDraftsQuota')}
            </span>
            <Sparkles className="w-4 h-4 text-primary dark:text-indigo-300" />
          </div>
          <p className="font-display text-[22px] font-semibold text-on-surface dark:text-white tabular-nums font-mono">
            {activeTenant.usage.aiGenerationsUsed} / {activeTenant.usage.aiGenerationsLimit}
          </p>
          <div className="h-1.5 w-full rounded-full bg-surface-container-low dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-primary-container rounded-full transition-all"
              style={{ width: `${aiPct}%` }}
            />
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 space-y-2.5">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-medium text-on-surface-variant dark:text-slate-400">
              {t('vaultStorageQuota')}
            </span>
            <Database className="w-4 h-4 text-secondary dark:text-emerald-400" />
          </div>
          <p className="font-display text-[22px] font-semibold text-on-surface dark:text-white tabular-nums font-mono">
            {activeTenant.usage.vaultStorageUsedMb.toFixed(1)} MB /{' '}
            {activeTenant.usage.vaultStorageLimitMb >= 1024
              ? `${(activeTenant.usage.vaultStorageLimitMb / 1024).toFixed(0)} GB`
              : `${activeTenant.usage.vaultStorageLimitMb} MB`}
          </p>
          <p className="text-[12px] text-on-surface-variant dark:text-slate-400 tabular-nums">
            {activeWorkspace.ngoProfile.documents.length}{' '}
            {language === 'fr' ? 'fichiers indexés' : 'indexed documents'}
          </p>
        </div>

        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 space-y-2.5">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-medium text-on-surface-variant dark:text-slate-400">
              {t('teamSeatsQuota')}
            </span>
            <Users className="w-4 h-4 text-primary dark:text-indigo-300" />
          </div>
          <p className="font-display text-[22px] font-semibold text-on-surface dark:text-white tabular-nums font-mono">
            {activeWorkspace.members.length} / {activeTenant.usage.seatsLimit}
          </p>
          <p className="text-[12px] text-on-surface-variant dark:text-slate-400">
            {language === 'fr' ? 'Votre rôle actuel :' : 'Your active role:'}{' '}
            <strong className="text-on-surface dark:text-white">
              {getLocalizedRoleName(currentRole, language)}
            </strong>
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Team Members & RBAC */}
        <section className="lg:col-span-7 bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-outline-variant dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-primary dark:text-indigo-300" />
              <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
                {language === 'fr'
                  ? `Membres de ${activeTenant.name}`
                  : `${activeTenant.name} Team & RBAC`}
              </h2>
            </div>
            {!permissions.canManageTeamAndBilling && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-on-surface-variant dark:text-slate-400">
                <Lock className="w-3.5 h-3.5" />
                <span>{language === 'fr' ? 'Lecture seule' : 'Admin required'}</span>
              </span>
            )}
          </div>

          <form
            onSubmit={handleInvite}
            className="p-5 bg-surface-container-low/40 dark:bg-slate-800/30 border-b border-outline-variant dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              disabled={!permissions.canManageTeamAndBilling}
              placeholder={language === 'fr' ? 'Nom complet' : 'Full name'}
              className="sm:col-span-4 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[13px] text-on-surface dark:text-white disabled:opacity-60"
            />
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              disabled={!permissions.canManageTeamAndBilling}
              placeholder="email@ngo.org"
              className="sm:col-span-4 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[13px] text-on-surface dark:text-white disabled:opacity-60"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as UserRole)}
              disabled={!permissions.canManageTeamAndBilling}
              className="sm:col-span-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-2.5 py-2 text-[12px] text-on-surface dark:text-white disabled:opacity-60"
            >
              {(ROLES || []).map((r) => (
                <option key={r} value={r}>
                  {getLocalizedRoleName(r, language)}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!permissions.canManageTeamAndBilling}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary-container text-on-primary text-[12px] font-semibold hover:bg-primary disabled:opacity-50 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{language === 'fr' ? 'Inviter' : 'Invite'}</span>
            </button>
          </form>

          <div className="divide-y divide-outline-variant/70 dark:divide-slate-800">
            {(activeWorkspace.members || []).map((member) => (
              <div
                key={member.id}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-primary-fixed dark:bg-indigo-950 text-on-primary-fixed-variant dark:text-indigo-200 flex items-center justify-center text-[12px] font-semibold shrink-0">
                    {member.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-on-surface dark:text-white truncate">
                      {member.name}
                    </p>
                    <p className="text-[12px] text-on-surface-variant dark:text-slate-400 truncate">
                      {member.email} · {member.status}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Role for ${member.name}`}
                    value={member.role}
                    disabled={!permissions.canManageTeamAndBilling}
                    onChange={(e) => {
                      updateMemberRole(member.id, e.target.value as UserRole);
                      onNotify(
                        language === 'fr'
                          ? `Rôle mis à jour pour ${member.name}.`
                          : `Updated role for ${member.name}.`,
                      );
                    }}
                    className="rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-2.5 py-1.5 text-[12px] font-medium text-on-surface dark:text-white disabled:opacity-60"
                  >
                    {(ROLES || []).map((r) => (
                      <option key={r} value={r}>
                        {getLocalizedRoleName(r, language)}
                      </option>
                    ))}
                  </select>

                  {permissions.canManageTeamAndBilling &&
                    activeWorkspace.members.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove ${member.name}`}
                        onClick={() => {
                          removeMember(member.id);
                          onNotify(
                            language === 'fr'
                              ? `${member.name} retiré de l'espace.`
                              : `Removed ${member.name} from workspace.`,
                          );
                        }}
                        className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/40 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right: SaaS Plan Tiers & Neon Setup Readiness */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
              {language === 'fr' ? 'Forfaits SaaS multi-tenant' : 'SaaS Subscription Tiers'}
            </h2>
            <div className="space-y-3">
              {(PLANS || []).map((plan) => {
                const isCurrent = activeTenant.plan === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`p-4 rounded-xl border transition-colors ${
                      isCurrent
                        ? 'border-primary-container bg-primary-fixed/25 dark:bg-indigo-950/40'
                        : 'border-outline-variant dark:border-slate-700 bg-surface-container-low/30 dark:bg-slate-800/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[14px] font-semibold text-on-surface dark:text-white">
                          {plan.id}
                        </p>
                        <p className="text-[12px] text-on-surface-variant dark:text-slate-400">
                          {language === 'fr' ? plan.highlightFr : plan.highlightEn}
                        </p>
                      </div>
                      <span className="font-mono text-[13px] font-semibold text-primary dark:text-indigo-300 shrink-0">
                        {plan.price}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 text-[12px] text-on-surface-variant dark:text-slate-300">
                      <span className="tabular-nums">
                        {plan.aiLimit} AI · {plan.storageLabel} · {plan.seats} seats
                      </span>
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 text-secondary dark:text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{language === 'fr' ? 'Actif' : 'Current'}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!permissions.canManageTeamAndBilling}
                          onClick={() => {
                            upgradePlan(plan.id);
                            onNotify(
                              language === 'fr'
                                ? `Forfait basculé vers ${plan.id}.`
                                : `Workspace plan updated to ${plan.id}.`,
                            );
                          }}
                          className="px-3 py-1 rounded-md bg-primary-container text-on-primary text-[12px] font-semibold hover:bg-primary disabled:opacity-50"
                        >
                          {language === 'fr' ? 'Choisir' : 'Select'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Neon Self-Hosting Readiness Card */}
          <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-secondary dark:text-emerald-400 shrink-0" />
              <h2 className="font-display text-[15px] font-semibold text-on-surface dark:text-white">
                {t('neonReadyTitle')}
              </h2>
            </div>
            <p className="text-[13px] text-on-surface-variant dark:text-slate-300 leading-relaxed">
              {t('neonReadyDesc')}
            </p>
            <div className="p-3 rounded-lg bg-surface-container-low dark:bg-slate-950 border border-outline-variant/70 dark:border-slate-800 font-mono text-[11px] text-on-surface dark:text-slate-200 space-y-1">
              <p>Tenant ID: {activeTenant.id}</p>
              <p>Schema: db/neon-schema.sql (RLS enabled)</p>
              <p>Env var: DATABASE_URL (.env.example)</p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
