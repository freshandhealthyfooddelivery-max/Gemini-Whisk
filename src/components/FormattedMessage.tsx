import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

function renderInline(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold text-white">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={i} className="px-1.5 py-0.5 rounded bg-black/35 text-[#8AB4F8] text-xs font-mono">{part.slice(1, -1)}</code>;
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export function FormattedMessage({ text }: { text: string }) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const segments = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed break-words">
      {segments.map((seg, idx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3);
          const firstNl = inner.indexOf('\n');
          const lang = firstNl > -1 ? inner.slice(0, firstNl).trim() || 'code' : 'code';
          const code = firstNl > -1 ? inner.slice(firstNl + 1) : inner;

          return (
            <div key={idx} className="rounded-2xl overflow-hidden border border-white/15 bg-[#0D0E10] my-2">
              <div className="flex items-center justify-between px-3.5 py-1.5 bg-white/5 text-[11px] text-zinc-400">
                <span className="uppercase font-mono">{lang}</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(code);
                    setCopiedIdx(idx);
                    setTimeout(() => setCopiedIdx(null), 1400);
                  }}
                  className="flex items-center gap-1 hover:text-white"
                >
                  {copiedIdx === idx ? <><Check className="w-3 h-3 text-emerald-400" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
                </button>
              </div>
              <pre className="p-3.5 overflow-x-auto text-xs font-mono text-zinc-200 leading-relaxed">{code}</pre>
            </div>
          );
        }

        const lines = seg.split('\n');
        return (
          <div key={idx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={lIdx} className="h-1" />;
              if (trimmed.startsWith('### ')) return <h3 key={lIdx} className="text-base font-semibold pt-1">{renderInline(trimmed.slice(4))}</h3>;
              if (trimmed.startsWith('## ')) return <h2 key={lIdx} className="text-lg font-semibold pt-1">{renderInline(trimmed.slice(3))}</h2>;
              if (trimmed.startsWith('# ')) return <h1 key={lIdx} className="text-xl font-bold pt-1">{renderInline(trimmed.slice(2))}</h1>;
              if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
                return (
                  <div key={lIdx} className="flex gap-2 pl-1">
                    <span className="text-[#8AB4F8]">•</span>
                    <div className="flex-1">{renderInline(trimmed.slice(2))}</div>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInline(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
                                 }
