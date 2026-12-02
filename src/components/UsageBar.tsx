import React from 'react';
import { RefreshCw, Cpu, Sparkles, Zap, Flame } from 'lucide-react';
import { UsageLedger } from '../types';

interface UsageBarProps {
  ledger: UsageLedger;
  refreshing: boolean;
  onRefresh: () => void;
  darkMode: boolean;
}

export function UsageBar({ ledger, refreshing, onRefresh, darkMode }: UsageBarProps) {
  const cfRemaining = Math.max(0, ledger.cfDailyLimit - ledger.cfUsedNeurons);
  const cfPercent = Math.round((cfRemaining / ledger.cfDailyLimit) * 100);

  return (
    <div
      className={`px-3 sm:px-4 py-1.5 border-b flex items-center gap-2 overflow-x-auto text-[11px] shrink-0 ${
        darkMode ? 'bg-[#18191B] border-[#333537]/60 text-zinc-300' : 'bg-zinc-50 border-zinc-200 text-zinc-700'
      }`}
    >
      <div
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/10 border border-orange-500/25 text-orange-300 shrink-0"
        title="Cloudflare Daily Free Neurons (resets 00:00 UTC)"
      >
        <Flame className="w-3 h-3" />
        <span className="font-semibold">CF:</span>
        <span>{cfRemaining.toLocaleString()}/{ledger.cfDailyLimit.toLocaleString()} N</span>
        <span className="text-[10px] opacity-75">({cfPercent}%)</span>
        {ledger.cfLastDelta !== null && ledger.cfLastDelta > 0 && (
          <span className="text-[10px] text-amber-200">-{ledger.cfLastDelta}</span>
        )}
      </div>

      <div
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-500/10 border border-purple-500/25 text-purple-300 shrink-0"
        title="Live Pollinations.ai Pollen Balance"
      >
        <Sparkles className="w-3 h-3" />
        <span className="font-semibold">Pollen:</span>
        <span>
          {ledger.pollinationsBalance !== null
            ? ledger.pollinationsBalance.toFixed(4)
            : 'Tap Sync'}
        </span>
        {ledger.pollinationsLastDelta !== null && ledger.pollinationsLastDelta > 0 && (
          <span className="text-[10px] text-pink-200">-{ledger.pollinationsLastDelta.toFixed(4)}</span>
        )}
      </div>

      <div
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-300 shrink-0"
        title="Today's Gemini Tokens & Requests used in this app"
      >
        <Cpu className="w-3 h-3" />
        <span className="font-semibold">Gemini:</span>
        <span>{ledger.geminiRequests} req • {ledger.geminiUsedTokens.toLocaleString()} tok</span>
      </div>

      {ledger.groqRemainingReq !== null && (
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 shrink-0"
          title="Live Groq Remaining Requests & Tokens"
        >
          <Zap className="w-3 h-3" />
          <span className="font-semibold">Groq:</span>
          <span>{ledger.groqRemainingReq} req</span>
          {ledger.groqRemainingTokens !== null && (
            <span className="opacity-80">• {ledger.groqRemainingTokens.toLocaleString()} tok</span>
          )}
        </div>
      )}

      {ledger.lastEventLabel && (
        <span className="text-[10px] text-zinc-400 truncate max-w-[200px] hidden md:inline">
          Last: {ledger.lastEventLabel}
        </span>
      )}

      <button
        onClick={onRefresh}
        disabled={refreshing}
        title="Refresh live balances from servers"
        className="ml-auto px-2 py-1 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center gap-1 shrink-0"
      >
        <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
        <span className="hidden sm:inline">Sync</span>
      </button>
    </div>
  );
}
