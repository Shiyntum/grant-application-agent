// src/components/NgoDatabaseView.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderUp,
  Presentation,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import type { NgoDocument, NgoProfile, VaultDocumentCategory } from '../types';

interface NgoDatabaseViewProps {
  profile: NgoProfile;
  onSaveProfile: (profile: NgoProfile) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const VAULT_CATEGORIES: VaultDocumentCategory[] = [
  'Past Grant',
  'Master Budget',
  'Pitch Deck',
  'Financial Statement',
  'Tax & Legal',
];

const SAMPLE_MOCK_DOCS: {
  name: string;
  category: VaultDocumentCategory;
  type: NgoDocument['type'];
  size: string;
  summary: string;
}[] = [
  {
    name: 'Climate_Water_Past_Grant_2025.pdf',
    category: 'Past Grant',
    type: 'pdf',
    size: '1.4 MB',
    summary: 'Funded $180,000 solar filtration grant · 100% milestone completion',
  },
  {
    name: 'FY26_Program_Budget_Allocation.xlsx',
    category: 'Master Budget',
    type: 'xlsx',
    size: '840 KB',
    summary: 'Unit cost breakdown ($12,500/micro-grid) & 10% indirect cost schedule',
  },
  {
    name: 'East_Africa_Impact_Pitch_Deck.pptx',
    category: 'Pitch Deck',
    type: 'slides',
    size: '4.2 MB',
    summary: '185,000+ beneficiaries · 62% waterborne illness reduction metrics',
  },
];

export const NgoDatabaseView: React.FC<NgoDatabaseViewProps> = ({
  profile,
  onSaveProfile,
  onNotify,
}) => {
  const { t } = useLanguage();
  const { permissions } = useTenant();
  
  // Maintain immediate draft state
  const [draft, setDraft] = useState<NgoProfile>(profile || {
    legalName: '',
    ein: '',
    ueiNumber: '',
    operatingBudget: '$0',
    missionNarrative: '',
    documents: [],
  });

  const [uploadMode, setUploadMode] = useState<'file' | 'text'>('file');
  const [uploadCategory, setUploadCategory] = useState<VaultDocumentCategory>('Past Grant');
  const [docTitle, setDocTitle] = useState('');
  const [docTextContent, setDocTextContent] = useState('');
  const [filterCategory, setFilterCategory] = useState<'All' | VaultDocumentCategory>('All');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync with incoming profile prop only when profile changes significantly
  useEffect(() => {
    if (profile) {
      setDraft(profile);
    }
  }, [profile?.legalName, profile?.ein]);

  const filteredDocs = useMemo(() => {
    const docs = Array.isArray(draft.documents) ? draft.documents : [];
    if (filterCategory === 'All') return docs;
    return docs.filter((d) => d.category === filterCategory);
  }, [draft.documents, filterCategory]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile(draft);
    onNotify('Knowledge Vault organization record saved and synced.');
  };

  const processFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const addedDocs: NgoDocument[] = Array.from(files).map((file, idx) => {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? 'pdf';
      const type: NgoDocument['type'] =
        ext === 'xlsx' || ext === 'csv'
          ? 'xlsx'
          : ext === 'ppt' || ext === 'pptx'
            ? 'slides'
            : ext === 'doc' || ext === 'docx'
              ? 'doc'
              : 'pdf';

      const sizeKb = Math.max(1, Math.round(file.size / 1024));
      const formattedSize =
        sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

      return {
        id: `doc-${Date.now()}-${idx}`,
        name: file.name,
        type,
        category: uploadCategory,
        size: formattedSize,
        updatedAt: new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: '2-digit',
          year: 'numeric',
        }),
        verified: true,
        summary:
          docTextContent.trim() ||
          `${uploadCategory} document indexed for AI proposal grounding and form auto-fill`,
      };
    });

    setDraft((prev) => {
      const updatedDocs = [...addedDocs, ...(prev.documents || [])];
      const updatedProfile = { ...prev, documents: updatedDocs };
      onSaveProfile(updatedProfile); // Immediately persist up-to-date profile
      return updatedProfile;
    });

    setDocTextContent('');
    onNotify(
      addedDocs.length === 1
        ? `Saved "${addedDocs[0].name}" to Knowledge Vault.`
        : `Saved ${addedDocs.length} documents to Knowledge Vault.`,
    );
  };

  const handleAddTextEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = docTitle.trim();
    const cleanBody = docTextContent.trim();
    if (!cleanTitle || !cleanBody) {
      onNotify('Please enter both a document title and text content.', true);
      return;
    }

    const safeName = cleanTitle.includes('.')
      ? cleanTitle
      : `${cleanTitle.replace(/\s+/g, '_')}.txt`;

    const newDoc: NgoDocument = {
      id: `doc-txt-${Date.now()}`,
      name: safeName,
      type: uploadCategory === 'Master Budget' ? 'xlsx' : uploadCategory === 'Pitch Deck' ? 'slides' : 'doc',
      category: uploadCategory,
      size: `${Math.max(1, Math.ceil(cleanBody.length / 1024))} KB`,
      updatedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      }),
      verified: true,
      summary: cleanBody.slice(0, 180) + (cleanBody.length > 180 ? '...' : ''),
    };

    setDraft((prev) => {
      const updatedDocs = [newDoc, ...(prev.documents || [])];
      const updatedProfile = {
        ...prev,
        missionNarrative: `${prev.missionNarrative || ''}\n\n[${uploadCategory}: ${cleanTitle}] ${cleanBody}`.trim(),
        documents: updatedDocs,
      };
      onSaveProfile(updatedProfile);
      return updatedProfile;
    });

    setDocTitle('');
    setDocTextContent('');
    onNotify(`Added "${safeName}" to Knowledge Vault and synced AI context.`);
  };

  const handleAddMockSample = (sample: (typeof SAMPLE_MOCK_DOCS)[number]) => {
    const newDoc: NgoDocument = {
      id: `doc-sample-${Date.now()}`,
      name: sample.name,
      type: sample.type,
      category: sample.category,
      size: sample.size,
      updatedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      }),
      verified: true,
      summary: sample.summary,
    };

    setDraft((prev) => {
      const updatedDocs = [newDoc, ...(prev.documents || [])];
      const updatedProfile = { ...prev, documents: updatedDocs };
      onSaveProfile(updatedProfile);
      return updatedProfile;
    });

    onNotify(`Added sample "${sample.name}" to Knowledge Vault.`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    processFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    processFiles(e.dataTransfer.files);
  };

  const handleRemoveDoc = (id: string) => {
    setDraft((prev) => {
      const updatedDocs = (prev.documents || []).filter((d) => d.id !== id);
      const updatedProfile = { ...prev, documents: updatedDocs };
      onSaveProfile(updatedProfile);
      return updatedProfile;
    });
    onNotify('Document removed from Knowledge Vault.');
  };

  const renderDocIcon = (type: NgoDocument['type']) => {
    if (type === 'xlsx') return <FileSpreadsheet className="w-4 h-4 text-secondary" />;
    if (type === 'slides') return <Presentation className="w-4 h-4 text-primary" />;
    return <FileText className="w-4 h-4 text-primary" />;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] leading-[36px] font-semibold tracking-tight text-on-surface dark:text-white text-balance">
            {t('navDatabase')}
          </h1>
          <p className="text-[14px] text-on-surface-variant dark:text-slate-300 mt-1">
            {t('vaultSubtitle')}
          </p>
        </div>
        <div className="text-[13px] font-medium text-secondary dark:text-emerald-400 inline-flex items-center gap-1.5 shrink-0">
          <CheckCircle2 className="w-4 h-4" />
          <span className="tabular-nums">
            {draft.documents?.length || 0} {t('documentsSaved')}
          </span>
        </div>
      </div>

      {/* Knowledge Vault Upload & Text Entry Panel */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2 bg-surface-container-low dark:bg-slate-800 p-1 rounded-lg border border-outline-variant/70 dark:border-slate-700 self-start">
            <button
              type="button"
              disabled={!permissions.canUploadVault}
              onClick={() => setUploadMode('file')}
              className={`px-3.5 py-1.5 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                uploadMode === 'file'
                  ? 'bg-primary-container text-on-primary shadow-sm'
                  : 'text-on-surface-variant dark:text-slate-300 hover:text-on-surface dark:hover:text-white'
              }`}
            >
              {t('uploadFiles')}
            </button>
            <button
              type="button"
              disabled={!permissions.canUploadVault}
              onClick={() => setUploadMode('text')}
              className={`px-3.5 py-1.5 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                uploadMode === 'text'
                  ? 'bg-primary-container text-on-primary shadow-sm'
                  : 'text-on-surface-variant dark:text-slate-300 hover:text-on-surface dark:hover:text-white'
              }`}
            >
              {t('pasteTextNotes')}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(VAULT_CATEGORIES || []).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setUploadCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap ${
                  uploadCategory === cat
                    ? 'bg-primary-fixed dark:bg-indigo-950 text-on-primary-fixed-variant dark:text-indigo-200 font-semibold'
                    : 'bg-surface-container-low dark:bg-slate-800 text-on-surface-variant dark:text-slate-300 hover:text-on-surface dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {uploadMode === 'file' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  fileInputRef.current?.click();
                }
              }}
              className={`lg:col-span-7 border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-primary-container bg-primary-fixed/40 dark:bg-indigo-950/50'
                  : 'border-outline-variant dark:border-slate-700 bg-surface-container-low/40 dark:bg-slate-950/50 hover:border-primary/60'
              }`}
            >
              <FolderUp className="w-8 h-8 text-primary dark:text-indigo-300 mb-2" />
              <p className="text-[14px] font-semibold text-on-surface dark:text-white">
                Drop {uploadCategory} files here, or click to upload
              </p>
              <p className="text-[12px] text-on-surface-variant dark:text-slate-400 mt-1">
                Supports PDF, XLSX, PPTX, DOCX, and TXT
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between gap-3 p-4 rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low/30 dark:bg-slate-800/30">
              <div>
                <p className="text-[13px] font-semibold text-on-surface dark:text-white mb-1">
                  Quick-Add Sample Files
                </p>
                <p className="text-[12px] text-on-surface-variant dark:text-slate-400 mb-3">
                  Instantly test adding a past grant, budget, or pitch deck to your Vault list:
                </p>
                <div className="space-y-2">
                  {(SAMPLE_MOCK_DOCS || []).map((sample) => (
                    <button
                      key={sample.name}
                      type="button"
                      onClick={() => handleAddMockSample(sample)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-900 hover:border-primary/50 text-left transition-colors cursor-pointer"
                    >
                      <span className="text-[12px] font-medium text-on-surface dark:text-white truncate">
                        + {sample.name}
                      </span>
                      <span className="text-[11px] text-primary dark:text-indigo-300 font-semibold shrink-0">
                        {sample.category}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Browse Local File</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAddTextEntry} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="vault-doc-title"
                  className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
                >
                  Document Title
                </label>
                <input
                  id="vault-doc-title"
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder={`e.g. ${uploadCategory} — Q4 Impact Summary`}
                  className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3.5 py-2 text-[14px] text-on-surface dark:text-white placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary-container"
                />
              </div>
              <div className="flex items-end">
                <p className="text-[12px] text-on-surface-variant dark:text-slate-400 pb-2">
                  Category selected:{' '}
                  <strong className="text-on-surface dark:text-white">{uploadCategory}</strong>
                </p>
              </div>
            </div>
            <div>
              <label
                htmlFor="vault-doc-text"
                className="block text-[13px] font-medium text-on-surface dark:text-slate-200 mb-1.5"
              >
                Paste Past Grant Narrative, Budget Breakdown, or Pitch Deck Metrics
              </label>
              <textarea
                id="vault-doc-text"
                rows={4}
                value={docTextContent}
                onChange={(e) => setDocTextContent(e.target.value)}
                placeholder="Paste key text, budget line items, or historical grant results here..."
                className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 p-3.5 text-[14px] text-on-surface dark:text-white placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary-container resize-y"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Save to Knowledge Vault</span>
              </button>
            </div>
          </form>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Organization Identifiers & Narrative */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-outline-variant/70 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Database className="w-[18px] h-[18px] text-primary dark:text-indigo-300" />
              <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
                Organization Profile Record
              </h2>
            </div>
            <span className="text-[12px] font-medium text-secondary dark:text-emerald-400">
              Verified
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-on-surface dark:text-slate-200 mb-1">
                Legal Name
              </label>
              <input
                type="text"
                value={draft.legalName || ''}
                onChange={(e) => setDraft({ ...draft, legalName: e.target.value })}
                className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[13px] text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-on-surface dark:text-slate-200 mb-1">
                EIN / Tax ID
              </label>
              <input
                type="text"
                value={draft.ein || ''}
                onChange={(e) => setDraft({ ...draft, ein: e.target.value })}
                className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[13px] font-mono text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-on-surface dark:text-slate-200 mb-1">
                SAM.gov UEI
              </label>
              <input
                type="text"
                value={draft.ueiNumber || ''}
                onChange={(e) => setDraft({ ...draft, ueiNumber: e.target.value })}
                className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[13px] font-mono text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-on-surface dark:text-slate-200 mb-1">
                Operating Budget
              </label>
              <input
                type="text"
                value={draft.operatingBudget || ''}
                onChange={(e) => setDraft({ ...draft, operatingBudget: e.target.value })}
                className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[13px] font-mono text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-on-surface dark:text-slate-200 mb-1">
              Master Organization Profile &amp; Impact History
            </label>
            <textarea
              rows={5}
              value={draft.missionNarrative || ''}
              onChange={(e) => setDraft({ ...draft, missionNarrative: e.target.value })}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 p-3 text-[13px] leading-relaxed text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Profile</span>
            </button>
          </div>
        </form>

        {/* Right: Saved Knowledge Vault Documents List */}
        <section className="lg:col-span-7 bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-outline-variant dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
              Saved Vault Documents ({filteredDocs.length})
            </h2>
            <div className="flex flex-wrap items-center gap-1 bg-surface-container-low dark:bg-slate-800 p-1 rounded-lg">
              {(['All', ...VAULT_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    filterCategory === cat
                      ? 'bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white shadow-sm'
                      : 'text-on-surface-variant dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low/70 dark:bg-slate-800/60 border-b border-outline-variant dark:border-slate-800 text-[12px] font-semibold text-on-surface-variant dark:text-slate-300">
                  <th className="py-2.5 px-6">Document &amp; Context</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 px-6 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/70 dark:divide-slate-800 text-[13px]">
                {(filteredDocs || []).map((doc) => (
                  <tr
                    key={doc.id}
                    className="hover:bg-surface-container-low/40 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3.5 px-6">
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 shrink-0">{renderDocIcon(doc.type)}</div>
                        <div>
                          <p className="font-medium text-on-surface dark:text-white">
                            {doc.name}
                          </p>
                          {doc.summary && (
                            <p className="text-[12px] text-on-surface-variant dark:text-slate-400 mt-0.5">
                              {doc.summary}
                            </p>
                          )}
                          <p className="text-[11px] text-outline dark:text-slate-500 mt-0.5">
                            Saved {doc.updatedAt}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-on-surface-variant dark:text-slate-300 whitespace-nowrap">
                      {doc.category}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-on-surface-variant dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {doc.size}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        aria-label={`Remove ${doc.name}`}
                        onClick={() => handleRemoveDoc(doc.id)}
                        className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredDocs.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-10 px-6 text-center text-[13px] text-on-surface-variant dark:text-slate-400"
                    >
                      No documents in this category yet. Upload a file or paste text above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};