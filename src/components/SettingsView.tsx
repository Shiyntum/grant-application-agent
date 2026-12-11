import React, { useEffect, useState } from 'react';
import { Building2, Globe, Lock, Moon, RotateCcw, Save, Sun } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import type { NgoProfile, ProposalLanguage, WorkspaceSettings } from '../types';

interface SettingsViewProps {
  settings: WorkspaceSettings;
  ngoProfile: NgoProfile;
  onUpdateSettings: (settings: WorkspaceSettings) => void;
  onUpdateNgoProfile: (profile: NgoProfile) => void;
  onResetWorkspace: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const OFFICER_ROLES = [
  'Grant Manager',
  'Program Director',
  'Executive Director',
  'Grants & Compliance Lead',
];

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  ngoProfile,
  onUpdateSettings,
  onUpdateNgoProfile,
  onResetWorkspace,
  onNotify,
}) => {
  const { language, setLanguage, t } = useLanguage();
  const { permissions } = useTenant();

  const [confirmReset, setConfirmReset] = useState(false);
  const [orgForm, setOrgForm] = useState<NgoProfile>(ngoProfile);

  useEffect(() => {
    setOrgForm(ngoProfile);
  }, [ngoProfile]);

  const toggleDarkMode = () => {
    const next = !settings.darkMode;
    onUpdateSettings({ ...settings, darkMode: next });
    onNotify(`Switched to ${next ? 'Dark' : 'Light'} appearance.`);
  };

  const handleSaveOrgInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissions.canEditOrgSettings) {
      onNotify(
        language === 'fr'
          ? 'Droits administrateur requis pour modifier l’organisation.'
          : 'Admin role required to update organization settings.',
        true,
      );
      return;
    }
    if (!orgForm.legalName.trim() || !orgForm.programDirector.trim()) {
      onNotify('Organization name and officer name are required.', true);
      return;
    }

    const updated: NgoProfile = {
      ...orgForm,
      directorInitials: computeInitials(orgForm.programDirector),
    };
    onUpdateNgoProfile(updated);
    onNotify(
      language === 'fr'
        ? 'Informations de l’organisation et profil du responsable enregistrés.'
        : 'Organization information and lead officer profile saved.',
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-[28px] leading-[36px] font-semibold tracking-tight text-on-surface dark:text-white">
          {t('settingsTitle')}
        </h1>
        <p className="text-[14px] text-on-surface-variant dark:text-slate-300 mt-1">
          {t('settingsSubtitle')}
        </p>
      </div>

      {/* Organization Information & Officer Profile */}
      <form
        onSubmit={handleSaveOrgInfo}
        className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-3 border-b border-outline-variant/60 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-primary dark:text-indigo-300 shrink-0" />
            <div>
              <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
                {t('orgInfoTitle')}
              </h2>
              <p className="text-[13px] text-on-surface-variant dark:text-slate-400">
                {language === 'fr'
                  ? 'Synchronisé avec le coffre documentaire, les propositions IA et les portails.'
                  : 'Synced across your tenant Knowledge Vault, AI proposals, and portal forms.'}
              </p>
            </div>
          </div>
          {!permissions.canEditOrgSettings && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-on-surface-variant dark:text-slate-400">
              <Lock className="w-3.5 h-3.5" />
              <span>Admin only</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label
              htmlFor="settings-org-name"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              Organization Name
            </label>
            <input
              id="settings-org-name"
              type="text"
              value={orgForm.legalName}
              onChange={(e) => setOrgForm({ ...orgForm, legalName: e.target.value })}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
          </div>

          <div>
            <label
              htmlFor="settings-officer-name"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              Primary Contact Name
            </label>
            <input
              id="settings-officer-name"
              type="text"
              value={orgForm.programDirector}
              onChange={(e) =>
                setOrgForm({ ...orgForm, programDirector: e.target.value })
              }
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
          </div>

          <div>
            <label
              htmlFor="settings-officer-role"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              Role / Title
            </label>
            <select
              id="settings-officer-role"
              value={
                OFFICER_ROLES.includes(orgForm.directorRole)
                  ? orgForm.directorRole
                  : 'Grant Manager'
              }
              onChange={(e) =>
                setOrgForm({ ...orgForm, directorRole: e.target.value })
              }
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            >
              {(OFFICER_ROLES || []).map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-email"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              Contact Email
            </label>
            <input
              id="settings-email"
              type="email"
              value={orgForm.contactEmail ?? ''}
              onChange={(e) => setOrgForm({ ...orgForm, contactEmail: e.target.value })}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
          </div>

          <div>
            <label
              htmlFor="settings-phone"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              Phone Number
            </label>
            <input
              id="settings-phone"
              type="tel"
              value={orgForm.phone ?? ''}
              onChange={(e) => setOrgForm({ ...orgForm, phone: e.target.value })}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] font-mono text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
          </div>

          <div>
            <label
              htmlFor="settings-website"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              Organization Website
            </label>
            <input
              id="settings-website"
              type="url"
              value={orgForm.website ?? ''}
              onChange={(e) => setOrgForm({ ...orgForm, website: e.target.value })}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
          </div>

          <div>
            <label
              htmlFor="settings-hq"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              Headquarters &amp; Service Region
            </label>
            <input
              id="settings-hq"
              type="text"
              value={orgForm.headquartersLocation ?? ''}
              onChange={(e) =>
                setOrgForm({ ...orgForm, headquartersLocation: e.target.value })
              }
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
          </div>

          <div>
            <label
              htmlFor="settings-ein"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              EIN / Tax ID
            </label>
            <input
              id="settings-ein"
              type="text"
              value={orgForm.ein}
              onChange={(e) => setOrgForm({ ...orgForm, ein: e.target.value })}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] font-mono text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
          </div>

          <div>
            <label
              htmlFor="settings-uei"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              SAM.gov UEI / Registry ID
            </label>
            <input
              id="settings-uei"
              type="text"
              value={orgForm.ueiNumber}
              onChange={(e) => setOrgForm({ ...orgForm, ueiNumber: e.target.value })}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] font-mono text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={!permissions.canEditOrgSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors shadow-sm disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{t('saveOrgInfo')}</span>
          </button>
        </div>
      </form>

      {/* Appearance & Interface Language */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
              {t('interfaceTheme')}
            </h2>
            <p className="text-[13px] text-on-surface-variant dark:text-slate-400 mt-0.5">
              Light / Dark
            </p>
          </div>
          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-800 text-[13px] font-semibold text-on-surface dark:text-white hover:bg-surface-container dark:hover:bg-slate-700 transition-colors shrink-0"
          >
            {settings.darkMode ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-primary" />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 sm:border-l sm:border-outline-variant/60 sm:dark:border-slate-800 sm:pl-6">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
              {language === 'fr' ? 'Langue de l’interface' : 'Interface Language'}
            </h2>
            <p className="text-[13px] text-on-surface-variant dark:text-slate-400 mt-0.5">
              English / Français
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'fr' : 'en')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-800 text-[13px] font-semibold text-on-surface dark:text-white hover:bg-surface-container dark:hover:bg-slate-700 transition-colors shrink-0"
          >
            <Globe className="w-4 h-4 text-primary dark:text-indigo-300" />
            <span>{language === 'en' ? 'Français' : 'English'}</span>
          </button>
        </div>
      </section>

      {/* AI Drafting Preferences */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
            {t('draftingDefaults')}
          </h2>
          <p className="text-[13px] text-on-surface-variant dark:text-slate-400 mt-0.5">
            {language === 'fr'
              ? 'Appliqué automatiquement lors de la rédaction IA.'
              : 'Applied automatically when generating new humanized grant drafts.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div>
            <label
              htmlFor="default-tone"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              Default Narrative Tone
            </label>
            <select
              id="default-tone"
              value={settings.defaultTone}
              onChange={(e) => {
                onUpdateSettings({
                  ...settings,
                  defaultTone: e.target.value as WorkspaceSettings['defaultTone'],
                });
                onNotify('Updated default proposal tone.');
              }}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[14px] text-on-surface dark:text-white"
            >
              <option value="Warm Executive Narrative">Warm Executive Narrative</option>
              <option value="Community Storytelling">Community Storytelling</option>
              <option value="Data-Driven Impact">Data-Driven Impact</option>
              <option value="Formal Institutional">Formal Institutional</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="word-limit"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              Summary Target Length
            </label>
            <select
              id="word-limit"
              value={settings.defaultWordLimit}
              onChange={(e) => {
                onUpdateSettings({
                  ...settings,
                  defaultWordLimit: Number(e.target.value),
                });
                onNotify('Updated executive summary target length.');
              }}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[14px] text-on-surface dark:text-white font-mono"
            >
              <option value={180}>180 words</option>
              <option value={250}>250 words</option>
              <option value={350}>350 words</option>
              <option value={500}>500 words</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="default-proposal-lang"
              className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
            >
              Default Output Language
            </label>
            <select
              id="default-proposal-lang"
              value={settings.defaultProposalLanguage}
              onChange={(e) => {
                onUpdateSettings({
                  ...settings,
                  defaultProposalLanguage: e.target.value as ProposalLanguage,
                });
                onNotify('Updated default AI proposal language.');
              }}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[14px] text-on-surface dark:text-white"
            >
              <option value="en">English</option>
              <option value="fr">Français</option>
              <option value="bilingual">Bilingual (EN + FR)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-outline-variant/60 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant/70 dark:border-slate-800 bg-surface-container-low/60 dark:bg-slate-800/50 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-on-surface dark:text-white">
                {t('humanizedModeLabel')}
              </p>
              <p className="text-[11px] text-on-surface-variant dark:text-slate-400">
                {t('humanizedModeDesc')}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.humanizedWriterMode ?? true}
              onClick={() => {
                const next = !(settings.humanizedWriterMode ?? true);
                onUpdateSettings({ ...settings, humanizedWriterMode: next });
                onNotify(
                  next
                    ? 'Humanized Writer Mode enabled.'
                    : 'Humanized Writer Mode disabled.',
                );
              }}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                (settings.humanizedWriterMode ?? true)
                  ? 'bg-emerald-600'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                  (settings.humanizedWriterMode ?? true)
                    ? 'translate-x-[18px]'
                    : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant/70 dark:border-slate-800 bg-surface-container-low/60 dark:bg-slate-800/50 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-on-surface dark:text-white">
                {t('statsInjectorLabel')}
              </p>
              <p className="text-[11px] text-on-surface-variant dark:text-slate-400">
                {t('statsInjectorDesc')}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.injectVaultStatistics ?? true}
              onClick={() => {
                const next = !(settings.injectVaultStatistics ?? true);
                onUpdateSettings({ ...settings, injectVaultStatistics: next });
                onNotify(
                  next
                    ? 'Knowledge Vault Statistics Injector enabled.'
                    : 'Statistics Injector disabled.',
                );
              }}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                (settings.injectVaultStatistics ?? true)
                  ? 'bg-primary-container'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                  (settings.injectVaultStatistics ?? true)
                    ? 'translate-x-[18px]'
                    : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Workspace Data Reset */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
            {t('restoreBaseline')}
          </h2>
          <p className="text-[13px] text-on-surface-variant dark:text-slate-400 mt-0.5">
            {language === 'fr'
              ? 'Réinitialiser tous les espaces multi-tenant aux données de démonstration.'
              : 'Restore demo multi-tenant organizations, grants, and Knowledge Vault records.'}
          </p>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-[13px] font-semibold text-on-surface dark:text-white hover:bg-surface-container-low dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{t('resetWorkspace')}</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-[13px] font-medium text-on-surface-variant dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onResetWorkspace();
                setConfirmReset(false);
              }}
              className="px-3.5 py-2 rounded-lg bg-error text-on-error text-[13px] font-semibold hover:opacity-90"
            >
              Confirm Reset
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
