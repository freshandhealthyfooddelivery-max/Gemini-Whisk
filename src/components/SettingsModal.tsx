import React, { useRef, useState } from 'react';
import { X, KeyRound, Check, ShieldCheck, Cloud, Download, Upload, Plus, Trash2 } from 'lucide-react';
import { AspectRatio, CustomGem, RealismStyle, ResolutionTier } from '../types';
import {
  ASPECT_RATIOS, CAMERA_PRESETS, CHAT_MODELS, IMAGE_MODELS,
  isBackendConfigured, REALISM_MODES, RESOLUTION_TIERS,
} from '../services/gemini';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  chatModel: string;
  onChangeChatModel: (model: string) => void;
  imageModel: string;
  onChangeImageModel: (model: string) => void;
  resolutionTier: ResolutionTier;
  onChangeResolution: (tier: ResolutionTier) => void;
  aspectRatio: AspectRatio;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  realismMode: RealismStyle;
  onChangeRealismMode: (style: RealismStyle) => void;
  cameraPreset: string;
  onChangeCameraPreset: (cam: string) => void;
  customGems: CustomGem[];
  onAddCustomGem: (gem: CustomGem) => void;
  onDeleteCustomGem: (id: string) => void;
  stats: { chats: number; images: number };
  onCloudSyncNow: () => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
}

export function SettingsModal({
  isOpen, onClose, apiKey, onSaveApiKey, chatModel, onChangeChatModel,
  imageModel, onChangeImageModel, resolutionTier, onChangeResolution,
  aspectRatio, onChangeAspectRatio, realismMode, onChangeRealismMode,
  cameraPreset, onChangeCameraPreset, customGems, onAddCustomGem, onDeleteCustomGem,
  stats, onCloudSyncNow, onExportBackup, onImportBackup,
}: SettingsModalProps) {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [saved, setSaved] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [gemName, setGemName] = useState('');
  const [gemInstr, setGemInstr] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(draftKey.trim());
    setSaved(true);
    setTimeout(() => { setSaved(false); onClose(); }, 600);
  };

  const handleSync = async () => {
    setSyncing(true);
    try { await onCloudSyncNow(); } finally { setSyncing(false); }
  };

  const handleCreateGem = () => {
    if (!gemName.trim() || !gemInstr.trim()) return;
    onAddCustomGem({
      id: `gem_${Date.now()}`,
      name: gemName.trim(),
      badge: gemName.trim().slice(0, 12),
      systemInstruction: gemInstr.trim(),
    });
    setGemName('');
    setGemInstr('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-[#1E1F20] border border-[#333537] rounded-3xl p-6 text-[#E3E3E3] shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold flex items-center gap-2"><KeyRound className="w-5 h-5 text-[#8AB4F8]" /> Studio Settings &amp; Gems</h2>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-white/10"><X className="w-5 h-5" /></button>
        </div>

        {isBackendConfigured && (
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
            <span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 shrink-0" /> Secure Server Active</span>
            <span className="text-[11px] text-emerald-200">{stats.chats} Chats • {stats.images} Pics</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-3">
          {!isBackendConfigured && (
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Gemini API Key</label>
              <input type="password" value={draftKey} onChange={(e) => setDraftKey(e.target.value)} placeholder="AQ... or AIza..." className="w-full px-3.5 py-2.5 rounded-xl bg-[#131314] border border-[#333537] text-sm outline-none" />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Chat Model</label>
              <select value={chatModel} onChange={(e) => onChangeChatModel(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-[#333537] text-xs outline-none">
                {CHAT_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Image Engine</label>
              <select value={imageModel} onChange={(e) => onChangeImageModel(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-[#333537] text-xs outline-none">
                {IMAGE_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Realism Style</label>
              <select value={realismMode} onChange={(e) => onChangeRealismMode(e.target.value as RealismStyle)} className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-[#333537] text-xs outline-none">
                {REALISM_MODES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Camera / Lens</label>
              <select value={cameraPreset} onChange={(e) => onChangeCameraPreset(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-[#333537] text-xs outline-none">
                {CAMERA_PRESETS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Quality (HD–8K)</label>
              <select value={resolutionTier} onChange={(e) => onChangeResolution(e.target.value as ResolutionTier)} className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-[#333537] text-xs outline-none">
                {RESOLUTION_TIERS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Aspect Ratio</label>
              <select value={aspectRatio} onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)} className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-[#333537] text-xs outline-none">
                {ASPECT_RATIOS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-[#333537] space-y-2">
            <div className="text-xs font-medium text-zinc-400">Create Custom Gem (AI Persona)</div>
            <div className="flex gap-2">
              <input type="text" value={gemName} onChange={(e) => setGemName(e.target.value)} placeholder="Name" className="w-28 px-3 py-1.5 rounded-xl bg-[#131314] border border-[#333537] text-xs outline-none" />
              <input type="text" value={gemInstr} onChange={(e) => setGemInstr(e.target.value)} placeholder="Behavior instructions..." className="flex-1 px-3 py-1.5 rounded-xl bg-[#131314] border border-[#333537] text-xs outline-none" />
              <button type="button" onClick={handleCreateGem} className="px-3 py-1.5 rounded-xl bg-purple-500/25 text-purple-200 text-xs"><Plus className="w-4 h-4" /></button>
            </div>
            {customGems.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {customGems.map((g) => (
                  <span key={g.id} className="px-2.5 py-1 rounded-full bg-[#131314] border border-[#333537] text-[11px] flex items-center gap-1.5">
                    {g.name}
                    <button type="button" onClick={() => onDeleteCustomGem(g.id)} className="text-zinc-500 hover:text-red-400"><Trash2 className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#333537] space-y-2">
            <div className="text-xs font-medium text-zinc-400">Account Cloud Backup</div>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" onClick={handleSync} disabled={syncing} className="px-3 py-2 rounded-xl bg-[#131314] border border-[#333537] hover:border-[#8AB4F8] text-xs flex items-center justify-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-emerald-400" /> {syncing ? 'Syncing' : 'Sync'}
              </button>
              <button type="button" onClick={onExportBackup} className="px-3 py-2 rounded-xl bg-[#131314] border border-[#333537] hover:border-[#8AB4F8] text-xs flex items-center justify-center gap-1.5">
                <Download className="w-3.5 h-3.5 text-[#8AB4F8]" /> Export
              </button>
              <button type="button" onClick={() => importRef.current?.click()} className="px-3 py-2 rounded-xl bg-[#131314] border border-[#333537] hover:border-[#8AB4F8] text-xs flex items-center justify-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-purple-400" /> Restore
              </button>
            </div>
            <input ref={importRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onImportBackup(file); }} />
          </div>

          <button type="submit" className="w-full py-2.5 rounded-full bg-[#8AB4F8] text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90">
            {saved ? <><Check className="w-4 h-4" /> Saved</> : 'Save Settings'}
          </button>
        </form>

        <div className="text-center text-[11px] text-zinc-500">Whisk Ultra Studio • Created by <span className="text-[#8AB4F8] font-semibold">NAHIM</span></div>
      </div>
    </div>
  );
                                                                                            }
