'use client';

import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { CATEGORY_LIST } from '@/engine/categories';
import { CategoryId } from '@/engine/types';

interface CategoryModalProps {
  open: boolean;
  activeCategory: CategoryId;
  onSelect: (id: CategoryId) => void;
  onClose: () => void;
}

export const CategoryModal: React.FC<CategoryModalProps> = ({
  open,
  activeCategory,
  onSelect,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#0D111A] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-amber-400 text-xs font-mono font-bold uppercase tracking-widest">
              <Sparkles className="w-3.5 h-3.5" /> 5 Proven YouTube Blueprints
            </div>
            <h2 className="text-lg font-extrabold text-white mt-0.5">
              Choose Your Channel Category
            </h2>
            <p className="text-xs text-slate-400">
              Loads the matching aesthetic pack, retention pacing threshold, prioritized visual primitives, SFX profile, and starter demo.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 p-6">
          {CATEGORY_LIST.map((cat) => {
            const isActive = cat.id === activeCategory;
            return (
              <button
                key={cat.id}
                data-testid={`category-${cat.id}`}
                onClick={() => onSelect(cat.id)}
                className={`text-left p-4 rounded-2xl border transition flex flex-col justify-between gap-3 group ${
                  isActive
                    ? 'bg-amber-500/10 border-amber-500/60 shadow-lg shadow-amber-500/10'
                    : 'bg-slate-900/80 border-slate-800 hover:border-slate-600 hover:bg-slate-900'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: cat.accentHex }}
                    />
                    <span className="text-[10px] font-mono text-slate-400">
                      {cat.rpmRange}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-slate-100 group-hover:text-amber-300 transition">
                    {cat.name}
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                    {cat.tagline}
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-2 border-t border-slate-800/80">
                  <div className="text-[10px] font-mono text-slate-400">
                    BENCHMARKS: <span className="text-slate-200">{cat.benchmarkChannels}</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {cat.recommendedPrimitives.slice(0, 3).map((p) => (
                      <span
                        key={p}
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
