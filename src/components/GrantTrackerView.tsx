import React, { useState, useEffect } from 'react';
import { 
  CheckSquare, 
  Square, 
  Plus, 
  Clock, 
  TrendingUp, 
  DollarSign, 
  Database, 
  RefreshCw 
} from 'lucide-react';

export type GrantStage = 'Drafting' | 'Submitted' | 'First Stage Passed' | 'Awarded' | 'Rejected';

export interface TrackedGrant {
  id: string;
  funder: string;
  title: string;
  amount: number;
  deadline: string;
  stage: GrantStage;
  notes?: string;
  is_automatic?: boolean;
}

export const GrantTrackerView: React.FC = () => {
  const [trackedGrants, setTrackedGrants] = useState<TrackedGrant[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // 1. Fetch live records from Neon PostgreSQL
  const fetchFromNeon = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/tracker');
      if (res.ok) {
        const data = await res.json();
        setTrackedGrants(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error('Failed to fetch from Neon', e);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    fetchFromNeon();
  }, []);

  // 2. Save/Update record in Neon
  const syncRecordToNeon = async (grant: TrackedGrant) => {
    setIsSyncing(true);
    try {
      await fetch('/api/tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(grant)
      });
      await fetchFromNeon();
    } catch (e) {
      console.error('Failed to sync to Neon', e);
    } finally {
      setIsSyncing(false);
    }
  };

  const [showAddModal, setShowAddModal] = useState(false);
  const [funder, setFunder] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [notes, setNotes] = useState('');

  const handleAddManualGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!funder || !title) return;

    const newGrant: TrackedGrant = {
      id: `grant-${Date.now()}`,
      funder,
      title,
      amount: Number(amount) || 0,
      deadline: deadline || '2027-12-31',
      stage: 'Submitted',
      notes,
      is_automatic: false
    };

    setShowAddModal(false);
    await syncRecordToNeon(newGrant);

    setFunder('');
    setTitle('');
    setAmount('');
    setDeadline('');
    setNotes('');
  };

  const handleUpdateStage = async (id: string, stage: GrantStage) => {
    const target = trackedGrants.find(g => g.id === id);
    if (target) {
      const updated = { ...target, stage };
      setTrackedGrants(prev => (prev || []).map(g => g.id === id ? updated : g));
      await syncRecordToNeon(updated);
    }
  };

  const totalPipeline = trackedGrants.reduce((acc, g) => acc + Number(g.amount || 0), 0);
  const totalWon = (Array.isArray(trackedGrants) ? trackedGrants : []).filter(g => g.stage === 'Awarded').reduce((acc, g) => acc + Number(g.amount || 0), 0);
  const activeCount = (Array.isArray(trackedGrants) ? trackedGrants : []).filter(g => g.stage === 'Submitted' || g.stage === 'First Stage Passed').length;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
              Institutional Lifecycle
            </span>
            <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
              <Database className="w-3.5 h-3.5" /> Neon PostgreSQL Connected
            </span>
            {isSyncing && (
              <span className="text-xs text-indigo-500 flex items-center gap-1 font-medium">
                <RefreshCw className="w-3 h-3 animate-spin" /> Syncing...
              </span>
            )}
          </div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-1">Grant Progression Tracker</h1>
          <p className="text-gray-500 text-sm mt-1">
            Track submitted grants from initial filing to shortlist and award payouts.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 shadow-sm transition"
        >
          <Plus className="w-4 h-4" /> Log Manual Grant
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Total Pipeline Value</p>
            <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">${(Number(totalPipeline) || 0).toLocaleString()}</h3>
            <p className="text-xs text-gray-500 mt-1">{(Array.isArray(trackedGrants) ? trackedGrants.length : 0)} grants saved in Neon DB</p>
          </div>
          <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-950 rounded-xl flex items-center justify-center text-indigo-600">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Active In Review</p>
            <h3 className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{activeCount} Grants</h3>
            <p className="text-xs text-emerald-600 font-medium mt-1">Live cloud state</p>
          </div>
          <div className="w-12 h-12 bg-blue-50 dark:bg-blue-950 rounded-xl flex items-center justify-center text-blue-600">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Total Funds Awarded</p>
            <h3 className="text-2xl font-bold text-emerald-600 mt-1">${(Number(totalWon) || 0).toLocaleString()}</h3>
            <p className="text-xs text-emerald-600 font-medium mt-1">Won capital</p>
          </div>
          <div className="w-12 h-12 bg-emerald-50 dark:bg-emerald-950 rounded-xl flex items-center justify-center text-emerald-600">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Main Tracking Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-gray-900 dark:text-white">Active Proposal Tracking & Milestones</h3>
            <p className="text-xs text-gray-500 mt-0.5">Click any stage milestone box to update the status in PostgreSQL.</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-gray-50/50 dark:bg-slate-800/50 text-gray-400 text-xs font-semibold uppercase tracking-wider">
                <th className="px-6 py-4">Funder & Project</th>
                <th className="px-6 py-4">Requested</th>
                <th className="px-6 py-4">Submitted</th>
                <th className="px-6 py-4">1st Stage Pass</th>
                <th className="px-6 py-4">Awarded (Won)</th>
                <th className="px-6 py-4">Rejected</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800 text-gray-600 dark:text-slate-300">
              {(Array.isArray(trackedGrants) ? trackedGrants.length : 0) === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-400 text-sm">
                    No proposals logged in Neon yet. Click "+ Log Manual Grant" above to add your first record!
                  </td>
                </tr>
              ) : (
                (trackedGrants || []).map((grant) => (
                  <tr key={grant.id} className="hover:bg-gray-50/50 dark:hover:bg-slate-800/40 transition">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-gray-900 dark:text-white">{grant.funder}</div>
                      <div className="text-xs text-gray-500">{grant.title}</div>
                      {grant.notes && <div className="text-[11px] text-gray-400 italic mt-0.5">{grant.notes}</div>}
                    </td>

                    <td className="px-6 py-4 font-semibold text-gray-900 dark:text-white">
                      ${Number(grant.amount).toLocaleString()}
                    </td>

                    <td className="px-6 py-4">
                      <button onClick={() => handleUpdateStage(grant.id, 'Submitted')} className="cursor-pointer">
                        {grant.stage === 'Submitted' || grant.stage === 'First Stage Passed' || grant.stage === 'Awarded' ? (
                          <CheckSquare className="w-5 h-5 text-indigo-600" />
                        ) : (
                          <Square className="w-5 h-5 text-gray-300" />
                        )}
                      </button>
                    </td>

                    <td className="px-6 py-4">
                      <button onClick={() => handleUpdateStage(grant.id, 'First Stage Passed')} className="cursor-pointer">
                        {grant.stage === 'First Stage Passed' || grant.stage === 'Awarded' ? (
                          <CheckSquare className="w-5 h-5 text-blue-600" />
                        ) : (
                          <Square className="w-5 h-5 text-gray-300" />
                        )}
                      </button>
                    </td>

                    <td className="px-6 py-4">
                      <button onClick={() => handleUpdateStage(grant.id, 'Awarded')} className="cursor-pointer">
                        {grant.stage === 'Awarded' ? (
                          <CheckSquare className="w-5 h-5 text-emerald-600" />
                        ) : (
                          <Square className="w-5 h-5 text-gray-300" />
                        )}
                      </button>
                    </td>

                    <td className="px-6 py-4">
                      <button onClick={() => handleUpdateStage(grant.id, 'Rejected')} className="cursor-pointer">
                        {grant.stage === 'Rejected' ? (
                          <CheckSquare className="w-5 h-5 text-red-500" />
                        ) : (
                          <Square className="w-5 h-5 text-gray-300" />
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Log Grant to Neon Database</h3>
            <form onSubmit={handleAddManualGrant} className="space-y-4 text-xs">
              <div>
                <label className="block text-gray-600 dark:text-slate-400 mb-1">Funder / Foundation Name</label>
                <input
                  type="text"
                  value={funder}
                  onChange={(e) => setFunder(e.target.value)}
                  placeholder="e.g. ACOHOF"
                  className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="block text-gray-600 dark:text-slate-400 mb-1">Proposal Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Education for all"
                  className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-600 dark:text-slate-400 mb-1">Amount ($)</label>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="12000000"
                    className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-gray-600 dark:text-slate-400 mb-1">Deadline Date</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-600 dark:text-slate-400 mb-1">Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Direct Neon PostgreSQL sync."
                  className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 rounded-lg dark:bg-slate-950 dark:text-white resize-none h-16"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700"
                >
                  Save to Neon
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};