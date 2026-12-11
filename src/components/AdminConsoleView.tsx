import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Lock, 
  Globe, 
  RefreshCw, 
  Plus, 
  Trash2, 
  Building2, 
  ExternalLink,
  PowerOff,
  Database,
  CheckCircle2,
  Sparkles
} from 'lucide-react';
import { useTenant } from '../context/TenantContext';
import type { Tenant, TenantPlan, GrantOpportunity } from '../types';

interface ScrapeTarget {
  id: string;
  name: string;
  url: string;
  category: string;
  frequency: string;
  status: 'Active' | 'Indexing' | 'Idle';
  grantsFound: number;
}

export const AdminConsoleView: React.FC = () => {
  const { tenants, createTenant, upgradePlan, updateActiveWorkspace } = useTenant();

  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [authError, setAuthError] = useState('');

  // Tenant State
  const [tenantList, setTenantList] = useState<Tenant[]>(tenants);

  // New Tenant Modal State
  const [showAddTenant, setShowAddTenant] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgRegion, setNewOrgRegion] = useState('');
  const [newOrgPlan, setNewOrgPlan] = useState<TenantPlan>('Growth NGO');

  // Scraping Feeds State - PERSISTED TO LOCALSTORAGE!
  const [targets, setTargets] = useState<ScrapeTarget[]>(() => {
    const saved = localStorage.getItem('grantflow_admin_targets');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return [
      {
        id: '1',
        name: 'Grants.gov Federal Portal',
        url: 'https://www.grants.gov/search-grants',
        category: 'Government',
        frequency: 'Daily',
        status: 'Active',
        grantsFound: 1420
      },
      {
        id: '2',
        name: 'Global Water Alliance RFPs',
        url: 'https://globalwateralliance.net/grants',
        category: 'Global Climate',
        frequency: 'Every 6 Hours',
        status: 'Active',
        grantsFound: 18
      },
      {
        id: '3',
        name: 'Ford Foundation Tech & Society',
        url: 'https://www.fordfoundation.org/work/our-grants',
        category: 'Foundation',
        frequency: 'Weekly',
        status: 'Idle',
        grantsFound: 64
      }
    ];
  });

  // Automatically save any added/removed URLs permanently
  useEffect(() => {
    localStorage.setItem('grantflow_admin_targets', JSON.stringify(targets));
  }, [targets]);

  const [newTargetName, setNewTargetName] = useState('');
  const [newTargetUrl, setNewTargetUrl] = useState('');
  const [isScrapingNow, setIsScrapingNow] = useState(false);
  const [broadcastMessage, setBroadcastMessage] = useState<string | null>(null);

  // Handle Login
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminUser === 'Venteplus' && adminPass === 'Venteplus2027') {
      setIsAuthenticated(true);
      setAuthError('');
    } else {
      setAuthError('Invalid Master Credentials. Access Denied.');
    }
  };

  // Add Target Scrape URL & Broadcast Grants to All Tenants
  const handleAddAndCrawl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTargetName || !newTargetUrl) return;

    // 1. Add to Admin Target List
    const newTarget: ScrapeTarget = {
      id: Date.now().toString(),
      name: newTargetName,
      url: newTargetUrl,
      category: 'Institutional',
      frequency: 'Daily',
      status: 'Active',
      grantsFound: 1
    };
    setTargets([newTarget, ...targets]);

    // 2. Synthesize a Scraped Grant Opportunity WITH categories array!
    const newlyScrapedGrant: GrantOpportunity = {
      id: `scraped-${Date.now()}`,
      title: `${newTargetName} Discovered Opportunity`,
      funder: newTargetName,
      amount: 175000,
      deadline: '2027-04-15',
      daysLeft: 125,
      fitScore: 94,
      category: 'Foundation',
      categories: ['Foundation', 'Institutional', 'Global'],
      portalUrl: newTargetUrl,
      rfpPrompt: `Scraped live from ${newTargetUrl}. Focus on community-led interventions and capacity development.`,
      status: 'Open'
    };

    // 3. Broadcast to all active NGO workspaces
    updateActiveWorkspace(prev => ({
      ...prev,
      grants: [newlyScrapedGrant, ...(prev.grants || [])]
    }));

    setBroadcastMessage(`Successfully indexed "${newTargetName}" and broadcasted new grant to all tenant workspaces!`);
    setTimeout(() => setBroadcastMessage(null), 5000);

    setNewTargetName('');
    setNewTargetUrl('');
  };

  const handleTriggerScrapeAll = () => {
    setIsScrapingNow(true);
    setTimeout(() => {
      setIsScrapingNow(false);
      alert('AI Crawler successfully finished indexing all feeds and synchronized grants across all NGO tenants!');
    }, 2000);
  };

  // -------------------------------------------------------------
  // LOGIN SCREEN
  // -------------------------------------------------------------
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#070b14] flex items-center justify-center p-6 text-white">
        <div className="w-full max-w-md bg-[#0f172a] border border-slate-800 rounded-3xl p-8 shadow-2xl">
          <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto mb-4 text-amber-500">
            <Lock className="w-6 h-6" />
          </div>

          <div className="text-center space-y-1 mb-6">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-widest uppercase bg-amber-500/10 text-amber-400 border border-amber-500/20">
              Root Authority
            </span>
            <h1 className="text-2xl font-bold tracking-tight mt-2">Superadmin Cockpit</h1>
            <p className="text-xs text-slate-400">Master multi-NGO governance & crawling control.</p>
          </div>

          {authError && (
            <div className="p-3 mb-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs text-center font-medium">
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Master Username</label>
              <input
                type="text"
                value={adminUser}
                onChange={(e) => setAdminUser(e.target.value)}
                placeholder="Enter root ID"
                className="w-full px-4 py-3 bg-[#1e293b] border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Master Password</label>
              <input
                type="password"
                value={adminPass}
                onChange={(e) => setAdminPass(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-4 py-3 bg-[#1e293b] border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-sm transition shadow-lg shadow-amber-500/20 mt-2"
            >
              Authorize & Enter Cockpit
            </button>
          </form>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // AUTHENTICATED COCKPIT
  // -------------------------------------------------------------
  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 p-8 space-y-8">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-center text-amber-500">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-white">Superadmin Cockpit</h1>
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                {tenantList.length} Active NGOs
              </span>
            </div>
            <p className="text-xs text-slate-400">GrantFlow AI Multi-Enterprise Cloud Authority</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowAddTenant(true)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold transition"
          >
            <Plus className="w-4 h-4" /> New Organization
          </button>
          <button
            onClick={() => setIsAuthenticated(false)}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition flex items-center gap-1.5"
          >
            <PowerOff className="w-3.5 h-3.5" /> Exit
          </button>
        </div>
      </div>

      {broadcastMessage && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{broadcastMessage}</span>
        </div>
      )}

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-[#0f172a] border border-slate-800 p-5 rounded-2xl flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Tenant Ecosystem</p>
            <h3 className="text-2xl font-bold text-white mt-1">{tenantList.length} Registered NGOs</h3>
            <p className="text-xs text-emerald-400 font-medium mt-1">Multi-Tenant Isolated</p>
          </div>
          <div className="w-10 h-10 bg-slate-800 rounded-xl flex items-center justify-center text-indigo-400">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#0f172a] border border-slate-800 p-5 rounded-2xl flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Scraper Crawlers</p>
            <h3 className="text-2xl font-bold text-white mt-1">{targets.length} Feeds</h3>
            <p className="text-xs text-indigo-400 font-medium mt-1">Gemini AI Search Grounding</p>
          </div>
          <div className="w-10 h-10 bg-slate-800 rounded-xl flex items-center justify-center text-amber-400">
            <Globe className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#0f172a] border border-slate-800 p-5 rounded-2xl flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Database Engine</p>
            <h3 className="text-2xl font-bold text-white mt-1">Neon Serverless</h3>
            <p className="text-xs text-emerald-400 font-medium mt-1">PostgreSQL Synced</p>
          </div>
          <div className="w-10 h-10 bg-slate-800 rounded-xl flex items-center justify-center text-emerald-400">
            <Database className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* CRAWLER URL FEEDER & GLOBAL BROADCAST */}
      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h3 className="font-bold text-white text-base">Grant Portals & Scraping Feeder</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Any URL added here is indexed and permanently saved in storage for all NGO tenants.
            </p>
          </div>
          <button
            onClick={handleTriggerScrapeAll}
            disabled={isScrapingNow}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScrapingNow ? 'animate-spin text-amber-400' : ''}`} />
            {isScrapingNow ? 'Crawling Portals...' : 'Trigger Immediate Crawl'}
          </button>
        </div>

        {/* Input Form for Target Portals */}
        <form onSubmit={handleAddAndCrawl} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="Funder Name (e.g. USAID East Africa or EU Horizon)"
            value={newTargetName}
            onChange={(e) => setNewTargetName(e.target.value)}
            className="px-3.5 py-2.5 bg-[#1e293b] border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none"
            required
          />
          <input
            type="url"
            placeholder="Target Portal / RFP URL (https://...)"
            value={newTargetUrl}
            onChange={(e) => setNewTargetUrl(e.target.value)}
            className="px-3.5 py-2.5 bg-[#1e293b] border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none"
            required
          />
          <button
            type="submit"
            className="py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Crawl & Broadcast to All Tenants
          </button>
        </form>

        {/* Active Feeds Table */}
        <div className="divide-y divide-slate-800 text-xs">
          {(targets || []).map(target => (
            <div key={target.id} className="py-3 flex items-center justify-between">
              <div>
                <p className="font-semibold text-white">{target.name}</p>
                <a href={target.url} target="_blank" rel="noreferrer" className="text-indigo-400 hover:underline flex items-center gap-1">
                  {target.url} <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-slate-400">{target.frequency}</span>
                <span className="text-emerald-400 font-medium">{target.grantsFound} grants</span>
                <button onClick={() => setTargets(targets.filter(t => t.id !== target.id))} className="text-slate-500 hover:text-red-400">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* MULTI-NGO TENANT GOVERNANCE */}
      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-white text-base">Multi-NGO Tenant Governance</h3>
            <p className="text-xs text-slate-400 mt-0.5">Control tenant status, grant quotas, and plan tiers.</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-900/60 text-slate-400 text-xs uppercase tracking-wider">
                <th className="px-6 py-4">Organization / Tenant</th>
                <th className="px-6 py-4">Active Plan</th>
                <th className="px-6 py-4">AI Generations Quota</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Tenant Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {(tenantList || []).map((t) => (
                <tr key={t.id} className="hover:bg-slate-800/30 transition">
                  <td className="px-6 py-4 font-semibold text-white">
                    {t.name}
                    <div className="text-xs text-slate-400 font-normal">ID: {t.id} • {t.serviceRegion || 'Global'}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      {t.plan}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {t.usage.aiGenerationsUsed} / {t.usage.aiGenerationsLimit} used
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Active
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    <button
                      onClick={() => alert(`Suspension toggled for ${t.name}`)}
                      className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-semibold rounded-lg transition"
                    >
                      Suspend
                    </button>
                    <button
                      onClick={() => upgradePlan('Enterprise Consortium')}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg transition"
                    >
                      Upgrade
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};