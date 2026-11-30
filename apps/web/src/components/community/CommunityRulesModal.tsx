'use client'

import React, { useState } from 'react'
import { ShieldCheck, Check, X } from 'lucide-react'

interface CommunityRule {
  id: number | string
  title: string
  desc: string
}

interface CommunityRulesModalProps {
  isOpen: boolean
  communityName: string
  rules: CommunityRule[]
  onClose: () => void
  onAgreeAndJoin: () => void
  isSubmitting?: boolean
}

export default function CommunityRulesModal({
  isOpen,
  communityName,
  rules,
  onClose,
  onAgreeAndJoin,
  isSubmitting = false,
}: CommunityRulesModalProps) {
  const [agreed, setAgreed] = useState(false)

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div 
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 shadow-2xl border border-gray-100 dark:border-slate-800 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
          aria-label="Close rules"
        >
          <X size={18} />
        </button>

        {/* Header Visual */}
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 flex items-center justify-center border border-brand-200 dark:border-brand-900/60 shadow-xs shrink-0">
            <ShieldCheck size={24} />
          </div>
          <div>
            <h3 className="text-lg font-black text-gray-900 dark:text-white leading-tight">
              Review Community Rules
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Before joining <strong className="text-gray-900 dark:text-gray-200">{communityName}</strong>, please agree to uphold these standards.
            </p>
          </div>
        </div>

        {/* Rules Listing */}
        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
          {rules.length === 0 ? (
            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-slate-800 text-xs text-gray-500 text-center">
              No specific guidelines defined. Standard community safety guidelines apply.
            </div>
          ) : (
            rules.map((rule, idx) => (
              <div
                key={rule.id || idx}
                className="p-3.5 rounded-2xl bg-gray-50/70 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-800 space-y-1"
              >
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                    {idx + 1}
                  </span>
                  <h4 className="text-xs font-bold text-gray-900 dark:text-white">
                    {rule.title}
                  </h4>
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-400 pl-7 leading-relaxed">
                  {rule.desc}
                </p>
              </div>
            ))
          )}
        </div>

        {/* Agreement Checkbox */}
        <div
          onClick={() => setAgreed(!agreed)}
          className="flex items-start gap-3 p-3.5 rounded-2xl bg-brand-50/50 dark:bg-brand-950/20 border border-brand-100 dark:border-brand-900/40 cursor-pointer select-none transition-all hover:bg-brand-50/80"
        >
          <div
            className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-colors mt-0.5 shrink-0 ${
              agreed
                ? 'bg-brand-600 border-brand-600 text-white'
                : 'border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800'
            }`}
          >
            {agreed && <Check size={14} strokeWidth={3} />}
          </div>
          <p className="text-xs text-gray-700 dark:text-gray-300 leading-snug">
            I understand and agree to follow these community rules. I acknowledge that violations may result in muting or removal.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-full text-xs font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!agreed || isSubmitting}
            onClick={onAgreeAndJoin}
            className="px-6 py-2.5 rounded-full text-xs font-bold bg-brand-600 hover:bg-brand-700 disabled:opacity-40 text-white shadow-md transition-all flex items-center gap-1.5"
          >
            <span>{isSubmitting ? 'Joining...' : 'Agree & Join Community'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
