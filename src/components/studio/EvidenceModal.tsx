'use client';

import React, { useState } from 'react';
import { BarChart3, FileText, Globe2, X } from 'lucide-react';
import {
  parseArticleEvidence,
  parseCsvEvidence,
  parseRouteEvidence,
} from '@/engine/evidence';
import { PrimitiveType } from '@/engine/types';

interface EvidenceModalProps {
  open: boolean;
  onClose: () => void;
  onApply: (primitive: PrimitiveType, props: Record<string, unknown>) => void;
}

export const EvidenceModal: React.FC<EvidenceModalProps> = ({ open, onClose, onApply }) => {
  const [tab, setTab] = useState<'article' | 'csv' | 'map'>('article');

  const [sourceUrl, setSourceUrl] = useState('https://www.wsj.com/markets');
  const [quoteText, setQuoteText] = useState(
    'Over 90% of modern money is created digitally by commercial banks the moment a loan is issued.'
  );

  const [chartTitle, setChartTitle] = useState('REVENUE SURGE ($B)');
  const [csvText, setCsvText] = useState('2021, 16.7\n2022, 26.9\n2023, 60.9\n2024, 130.5');

  const [mapTitle, setMapTitle] = useState('SUBSEA FIBER ROUTE');
  const [routeText, setRouteText] = useState('New York -> London -> Suez -> Singapore -> Tokyo');

  if (!open) return null;

  const handleInsert = () => {
    if (tab === 'article') {
      onApply('ArticleHighlight', parseArticleEvidence(quoteText, sourceUrl));
    } else if (tab === 'csv') {
      onApply('LiveChart', parseCsvEvidence(csvText, chartTitle));
    } else {
      onApply('VectorMap', parseRouteEvidence(routeText, mapTitle));
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#0F141E] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-100">
              Paste Real Evidence → Instant Visual
            </h3>
            <p className="text-xs text-slate-400">
              Turn quotes, CSV numbers, or city routes into animated Vox/Harris-style diagrams in 1 click.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode selector */}
        <div className="grid grid-cols-3 gap-2 p-4 pb-0">
          {[
            { id: 'article', label: 'Article / Quote', icon: FileText },
            { id: 'csv', label: 'CSV / Numbers', icon: BarChart3 },
            { id: 'map', label: 'Cities → Map', icon: Globe2 },
          ].map((m) => {
            const Icon = m.icon;
            const active = tab === m.id;
            return (
              <button
                key={m.id}
                data-testid={`evidence-tab-${m.id}`}
                onClick={() => setTab(m.id as 'article' | 'csv' | 'map')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold border transition ${
                  active
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" /> {m.label}
              </button>
            );
          })}
        </div>

        <div className="p-5 flex flex-col gap-3.5">
          {tab === 'article' && (
            <>
              <label className="flex flex-col gap-1.5 text-xs text-slate-300 font-semibold">
                Source Publication or Article URL
                <input
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 font-mono focus:outline-none focus:border-amber-500"
                  placeholder="https://reuters.com/... or MIT STUDY"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-slate-300 font-semibold">
                Quote or Key Excerpt (auto-sweeps animated highlighter)
                <textarea
                  data-testid="evidence-quote"
                  rows={4}
                  value={quoteText}
                  onChange={(e) => setQuoteText(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </label>
            </>
          )}

          {tab === 'csv' && (
            <>
              <label className="flex flex-col gap-1.5 text-xs text-slate-300 font-semibold">
                Chart Title
                <input
                  value={chartTitle}
                  onChange={(e) => setChartTitle(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 font-mono focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-slate-300 font-semibold">
                Paste Label, Value Rows (CSV / Colon / Tab)
                <textarea
                  data-testid="evidence-csv"
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 font-mono focus:outline-none focus:border-amber-500"
                  placeholder={'2021, 16.7\n2022, 26.9\n2023, 60.9'}
                />
              </label>
            </>
          )}

          {tab === 'map' && (
            <>
              <label className="flex flex-col gap-1.5 text-xs text-slate-300 font-semibold">
                Map Header Label
                <input
                  value={mapTitle}
                  onChange={(e) => setMapTitle(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 font-mono focus:outline-none focus:border-amber-500"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-slate-300 font-semibold">
                Route Cities (separated by → or commas)
                <input
                  data-testid="evidence-route"
                  value={routeText}
                  onChange={(e) => setRouteText(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 font-mono focus:outline-none focus:border-amber-500"
                  placeholder="New York -> Frankfurt -> Suez -> Tokyo"
                />
              </label>
              <p className="text-[11px] text-slate-400">
                Built-in coordinates for 30+ world hubs (New York, London, Frankfurt, Suez, Dubai, Mumbai, Singapore, Taiwan, Tokyo, Sydney, Panama, etc.).
              </p>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 flex justify-end gap-2 bg-slate-950/60">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            data-testid="evidence-apply"
            onClick={handleInsert}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20"
          >
            Apply to Selected Beat
          </button>
        </div>
      </div>
    </div>
  );
};
