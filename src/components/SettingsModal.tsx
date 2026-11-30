import React, { useState } from 'react';
import { X, KeyRound, Check, ShieldCheck } from 'lucide-react';
import { CHAT_MODELS, IMAGE_MODELS, isBackendConfigured } from '../services/gemini';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  chatModel: string;
  onChangeChatModel: (model: string) => void;
  imageModel: string;
  onChangeImageModel: (model: string) => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  apiKey,
  onSaveApiKey,
  chatModel,
  onChangeChatModel,
  imageModel,
  onChangeImageModel,
}: SettingsModalProps) {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [saved, setSaved] = useState(false);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(draftKey.trim());
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-[#1E1F20] border border-[#333537] rounded-3xl p-6 text-[#E3E3E3] shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#8AB4F8]" />
            API &amp; Model Settings
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isBackendConfigured && (
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            Connected to secure backend server. Your API key is safely hidden on Vercel.
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          {!isBackendConfigured && (
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Gemini API Key (Google AI Studio)
              </label>
              <input
                type="password"
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="AIza..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#131314] border border-[#333537] text-sm outline-none focus:border-[#8AB4F8]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Default Chat Model
            </label>
            <select
              value={chatModel}
              onChange={(e) => onChangeChatModel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#131314] border border-[#333537] text-sm outline-none"
            >
              {CHAT_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Default Image Model (Whisk &amp; Create Image)
            </label>
            <select
              value={imageModel}
              onChange={(e) => onChangeImageModel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#131314] border border-[#333537] text-sm outline-none"
            >
              {IMAGE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-full bg-[#8AB4F8] text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition"
          >
            {saved ? (
              <>
                <Check className="w-4 h-4" /> Saved
              </>
            ) : (
              'Save Settings'
            )}
          </button>
        </form>
      </div>
    </div>
  );
            }
