import React, { useEffect, useRef, useState } from 'react';
import {
  X, KeyRound, Check, ShieldCheck, Cloud, Download, Upload, Plus, Trash2, Plug, Power, RefreshCw,
} from 'lucide-react';
import { AspectRatio, CustomApiProvider, CustomGem, RealismStyle, ResolutionTier } from '../types';
import {
  ASPECT_RATIOS, CAMERA_PRESETS, CHAT_MODELS, getCustomApis, IMAGE_MODELS,
  REALISM_MODES, RESOLUTION_TIERS, saveCustomApis,
} from '../services/gemini';
import { connectGoogleDrive } from '../lib/firebase';
import { isGoogleDriveConnected } from '../lib/googleDrive';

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
  googleDriveAutoBackup?: boolean;
  onToggleGoogleDriveAutoBackup?: (enabled: boolean) => void;
  driveStatusMsg?: string;
}

export function SettingsModal({
  isOpen, onClose, apiKey, onSaveApiKey, chatModel, onChangeChatModel,
  imageModel, onChangeImageModel, resolutionTier, onChangeResolution,
  aspectRatio, onChangeAspectRatio, realismMode, onChangeRealismMode,
  cameraPreset, onChangeCameraPreset, customGems, onAddCustomGem, onDeleteCustomGem,
  stats, onCloudSyncNow, onExportBackup, onImportBackup,
  googleDriveAutoBackup = true, onToggleGoogleDriveAutoBackup, driveStatusMsg,
}: SettingsModalProps) {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [saved, setSaved] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [driveConnected, setDriveConnected] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [gemName, setGemName] = useState('');
  const [gemInstr, setGemInstr] = useState('');

  const [customApis, setCustomApis] = useState<CustomApiProvider[]>([]);
  const [showAddApi, setShowAddApi] = useState(false);
  const [apiName, setApiName] = useState('');
  const [apiKind, setApiKind] = useState<'text' | 'image'>('text');
  const [apiEndpoint, setApiEndpoint] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [apiModelId, setApiModelId] = useState('');
  const [apiLimitLabel, setApiLimitLabel] = useState('');

  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftKey(apiKey);
    if (isOpen) {
      setCustomApis(getCustomApis());
      setDriveConnected(isGoogleDriveConnected());
    }
  }, [apiKey, isOpen]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(draftKey.trim());
    setSaved(true);
    setTimeout(() => { setSaved(false); onClose(); }, 600);
  };

  const handleConnectDrive = async () => {
    setConnectingDrive(true);
    try {
      const ok = await connectGoogleDrive();
      setDriveConnected(ok);
    } finally {
      setConnectingDrive(false);
    }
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

  const handleAddCustomApi = () => {
    if (!apiName.trim() || !apiEndpoint.trim() || !apiModelId.trim()) return;
    const nextItem: CustomApiProvider = {
      id: `api_${Date.now()}`,
      name: apiName.trim(),
      kind: apiKind,
      endpoint: apiEndpoint.trim(),
      apiKey: apiSecret.trim(),
      modelId: apiModelId.trim(),
      dailyLimitLabel: apiLimitLabel.trim() || 'Free Custom API',
      enabled: true,
    };
    const next = [...customApis, nextItem];
    setCustomApis(next);
    saveCustomApis(next);
    setApiName('');
    setApiEndpoint('');
    setApiSecret('');
    setApiModelId('');
    setApiLimitLabel('');
    setShowAddApi(false);
  };

  const handleToggleCustomApi = (id: string) => {
    const next = customApis.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a));
    setCustomApis(next);
    saveCustomApis(next);
  };

  const handleDeleteCustomApi = (id: string) => {
    const next = customApis.filter((a) => a.id !== id);
    setCustomApis(next);
    saveCustomApis(next);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-[#181A20] border border-[#333537] rounded-3xl p-6 text-[#E3E3E3] shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold flex items-center gap-2"><KeyRound className="w-5 h-5 text-[#38BDF8]" /> TriFlow Studio Settings</h2>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-white/10"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
          <span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 shrink-0" /> Global + Company Auto Active</span>
          <span className="text-[11px] text-emerald-200">{stats.chats} Chats • {stats.images} Media</span>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1">Optional Personal Gemini Key (Backup Override)</label>
            <input type="password" value={draftKey} onChange={(e) => setDraftKey(e.target.value)} placeholder="Leave blank to use server key, or paste AIza..." className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E0F12] border border-[#333537] text-sm outline-none" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Default Chat Model</label>
              <select value={chatModel} onChange={(e) => onChangeChatModel(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#0E0F12] border border-[#333537] text-xs outline-none">
                {CHAT_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Default Image Engine</label>
              <select value={imageModel} onChange={(e) => onChangeImageModel(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#0E0F12] border border-[#333537] text-xs outline-none">
                {IMAGE_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Realism Style</label>
              <select value={realismMode} onChange={(e) => onChangeRealismMode(e.target.value as RealismStyle)} className="w-full px-3 py-2 rounded-xl bg-[#0E0F12] border border-[#333537] text-xs outline-none">
                {REALISM_MODES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Lens Preset</label>
              <select value={cameraPreset} onChange={(e) => onChangeCameraPreset(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#0E0F12] border border-[#333537] text-xs outline-none">
                {CAMERA_PRESETS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Quality (HD–8K)</label>
              <select value={resolutionTier} onChange={(e) => onChangeResolution(e.target.value as ResolutionTier)} className="w-full px-3 py-2 rounded-xl bg-[#0E0F12] border border-[#333537] text-xs outline-none">
                {RESOLUTION_TIERS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Aspect Ratio</label>
              <select value={aspectRatio} onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)} className="w-full px-3 py-2 rounded-xl bg-[#0E0F12] border border-[#333537] text-xs outline-none">
                {ASPECT_RATIOS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-[#333537] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#38BDF8] flex items-center gap-1.5">
                <Plug className="w-3.5 h-3.5" /> Plug-and-Play Custom APIs
              </span>
              <button
                type="button"
                onClick={() => setShowAddApi((v) => !v)}
                className="px-2.5 py-1 rounded-full bg-[#38BDF8]/15 text-[#38BDF8] text-[11px] font-medium flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> {showAddApi ? 'Close' : 'Add Custom API'}
              </button>
            </div>

            {showAddApi && (
              <div className="p-3 rounded-2xl bg-[#0E0F12] border border-[#38BDF8]/30 space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" value={apiName} onChange={(e) => setApiName(e.target.value)} placeholder="Name (e.g. Cerebras)" className="px-2.5 py-1.5 rounded-xl bg-[#181A20] border border-[#333537] outline-none" />
                  <select value={apiKind} onChange={(e) => setApiKind(e.target.value as 'text' | 'image')} className="px-2.5 py-1.5 rounded-xl bg-[#181A20] border border-[#333537] outline-none">
                    <option value="text">Text / Chat API</option>
                    <option value="image">Image Gen API</option>
                  </select>
                </div>
                <input type="text" value={apiEndpoint} onChange={(e) => setApiEndpoint(e.target.value)} placeholder="Endpoint URL (e.g. https://api.../v1/chat/completions)" className="w-full px-2.5 py-1.5 rounded-xl bg-[#181A20] border border-[#333537] outline-none" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" value={apiModelId} onChange={(e) => setApiModelId(e.target.value)} placeholder="Model ID (e.g. llama-3.3-70b)" className="px-2.5 py-1.5 rounded-xl bg-[#181A20] border border-[#333537] outline-none" />
                  <input type="text" value={apiLimitLabel} onChange={(e) => setApiLimitLabel(e.target.value)} placeholder="Limit (e.g. 100/day)" className="px-2.5 py-1.5 rounded-xl bg-[#181A20] border border-[#333537] outline-none" />
                </div>
                <input type="password" value={apiSecret} onChange={(e) => setApiSecret(e.target.value)} placeholder="API Key (Bearer token)" className="w-full px-2.5 py-1.5 rounded-xl bg-[#181A20] border border-[#333537] outline-none" />
                <button
                  type="button"
                  onClick={handleAddCustomApi}
                  disabled={!apiName.trim() || !apiEndpoint.trim() || !apiModelId.trim()}
                  className="w-full py-2 rounded-xl bg-[#38BDF8] text-zinc-950 font-semibold disabled:opacity-40"
                >
                  Save &amp; Connect API
                </button>
              </div>
            )}

            {customApis.length > 0 && (
              <div className="space-y-1.5">
                {customApis.map((api) => (
                  <div key={api.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0E0F12] border border-[#333537] text-xs">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{api.name} <span className="text-[10px] text-zinc-400">({api.kind} • {api.modelId})</span></div>
                      <div className="text-[10px] text-zinc-500 truncate">{api.dailyLimitLabel}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" onClick={() => handleToggleCustomApi(api.id)} className={`p-1.5 rounded-lg ${api.enabled ? 'text-emerald-400 bg-emerald-500/10' : 'text-zinc-500'}`} title="Toggle On/Off">
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => handleDeleteCustomApi(api.id)} className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#333537] space-y-2">
            <div className="text-xs font-medium text-zinc-400">Create Custom Gem (AI Persona)</div>
            <div className="flex gap-2">
              <input type="text" value={gemName} onChange={(e) => setGemName(e.target.value)} placeholder="Name" className="w-28 px-3 py-1.5 rounded-xl bg-[#0E0F12] border border-[#333537] text-xs outline-none" />
              <input type="text" value={gemInstr} onChange={(e) => setGemInstr(e.target.value)} placeholder="Behavior instructions..." className="flex-1 px-3 py-1.5 rounded-xl bg-[#0E0F12] border border-[#333537] text-xs outline-none" />
              <button type="button" onClick={handleCreateGem} className="px-3 py-1.5 rounded-xl bg-purple-500/25 text-purple-200 text-xs"><Plus className="w-4 h-4" /></button>
            </div>
            {customGems.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {customGems.map((g) => (
                  <span key={g.id} className="px-2.5 py-1 rounded-full bg-[#0E0F12] border border-[#333537] text-[11px] flex items-center gap-1.5">
                    {g.name}
                    <button type="button" onClick={() => onDeleteCustomGem(g.id)} className="text-zinc-500 hover:text-red-400"><Trash2 className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#333537] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5" /> Direct Google Drive Auto-Backup
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full border ${driveConnected ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' : 'bg-amber-500/15 text-amber-300 border-amber-500/35'}`}>
                {driveConnected ? 'Drive Connected' : 'Reconnect Needed'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {onToggleGoogleDriveAutoBackup && (
                <button
                  type="button"
                  onClick={() => onToggleGoogleDriveAutoBackup(!googleDriveAutoBackup)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium ${googleDriveAutoBackup ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : 'bg-[#0E0F12] border-[#333537] text-zinc-400'}`}
                >
                  Auto-Backup: {googleDriveAutoBackup ? 'ON' : 'OFF'}
                </button>
              )}
              <button
                type="button"
                onClick={handleConnectDrive}
                disabled={connectingDrive}
                className="px-3 py-1.5 rounded-xl bg-[#0E0F12] border border-[#38BDF8]/40 text-[#38BDF8] text-xs font-medium flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${connectingDrive ? 'animate-spin' : ''}`} />
                {driveConnected ? 'Refresh Drive' : 'Connect Google Drive'}
              </button>
            </div>

            {driveStatusMsg && (
              <div className="text-[11px] text-zinc-400">{driveStatusMsg}</div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <button type="button" onClick={handleSync} disabled={syncing} className="px-3 py-2 rounded-xl bg-[#0E0F12] border border-[#333537] hover:border-[#38BDF8] text-xs flex items-center justify-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-emerald-400" /> {syncing ? 'Uploading' : 'Backup All'}
              </button>
              <button type="button" onClick={onExportBackup} className="px-3 py-2 rounded-xl bg-[#0E0F12] border border-[#333537] hover:border-[#38BDF8] text-xs flex items-center justify-center gap-1.5">
                <Download className="w-3.5 h-3.5 text-[#38BDF8]" /> Export
              </button>
              <button type="button" onClick={() => importRef.current?.click()} className="px-3 py-2 rounded-xl bg-[#0E0F12] border border-[#333537] hover:border-[#38BDF8] text-xs flex items-center justify-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-purple-400" /> Restore
              </button>
            </div>
            <input ref={importRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onImportBackup(file); }} />
          </div>

          <button type="submit" className="w-full py-2.5 rounded-full bg-[#38BDF8] text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90">
            {saved ? <><Check className="w-4 h-4" /> Saved</> : 'Save Settings'}
          </button>
        </form>

        <div className="text-center text-[11px] text-zinc-500">TriFlow AI Studio • Created by <span className="text-[#38BDF8] font-semibold">NAHIM</span></div>
      </div>
    </div>
  );
}
