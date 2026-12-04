import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Plus, MessageSquare, Layers, Settings, LogOut, Trash2, Sun, Moon,
  X, Pin, Sparkles, Cloud, Search, Image as ImageIcon, Film, LogIn,
} from 'lucide-react';
import { AppMode, ChatSession, CustomGem } from '../types';
import { TriFlowLogo } from './TriFlowLogo';

interface SidebarProps {
  isOpen: boolean;
  isDesktopView: boolean;
  onCloseMobile: () => void;
  user: User | null;
  mode: AppMode;
  onSelectMode: (mode: AppMode) => void;
  sessions: ChatSession[];
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  onNewChat: (gemId?: string) => void;
  onDeleteSession: (id: string) => void;
  onTogglePinSession: (id: string) => void;
  allGems: CustomGem[];
  activeGemId: string;
  onSelectGem: (gemId: string) => void;
  onOpenSettings: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  galleryCount: number;
}

export function Sidebar({
  isOpen, isDesktopView, onCloseMobile, user, mode, onSelectMode,
  sessions, activeSessionId, onSelectSession, onNewChat, onDeleteSession,
  onTogglePinSession, allGems, activeGemId, onSelectGem, onOpenSettings,
  onSignIn, onSignOut, darkMode, onToggleDarkMode, galleryCount,
}: SidebarProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredSessions = [...sessions]
    .filter((s) => s.title.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });

  return (
    <>
      {!isDesktopView && isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-30 lg:hidden" onClick={onCloseMobile} />
      )}

      <aside
        className={`safe-top safe-bottom ${
          isDesktopView
            ? isOpen ? 'static w-64 shrink-0 flex' : 'hidden'
            : `fixed lg:static inset-y-0 left-0 z-40 w-72 flex transition-transform duration-200 ${isOpen ? 'translate-x-0' : '-translate-x-full lg:hidden'}`
        } flex-col border-r ${darkMode ? 'triflow-glass border-white/10 text-[#ECEFF6]' : 'bg-white/90 backdrop-blur-xl border-zinc-200 text-zinc-900'}`}
      >
        <div className="px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <TriFlowLogo className="w-8 h-8" />
            <div>
              <div className="font-display font-bold text-base tracking-tight leading-none gemini-gradient-text">TriFlow AI</div>
              <div className="text-[10px] text-zinc-400 mt-0.5">Gemini • Whisk • Flow</div>
            </div>
          </div>
          {!isDesktopView && (
            <button onClick={onCloseMobile} className="lg:hidden p-1.5 rounded-xl hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="px-3 space-y-2.5">
          <button
            onClick={() => { onSelectMode('chat'); onNewChat('default'); if (!isDesktopView) onCloseMobile(); }}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold gemini-sparkle-bg text-white shadow-lg shadow-sky-500/15 hover:opacity-95 transition"
          >
            <Plus className="w-4 h-4" /> New Creation
          </button>

          <div className={`p-1 rounded-2xl grid grid-cols-4 gap-1 border ${darkMode ? 'bg-[#07090F]/80 border-white/10' : 'bg-zinc-200/70 border-zinc-300'}`}>
            <button
              onClick={() => { onSelectMode('chat'); if (!isDesktopView) onCloseMobile(); }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium transition ${
                mode === 'chat' ? 'bg-[#38BDF8]/20 text-[#38BDF8] shadow-sm' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" /> Gemini
            </button>
            <button
              onClick={() => { onSelectMode('whisk'); if (!isDesktopView) onCloseMobile(); }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium transition ${
                mode === 'whisk' ? 'bg-purple-500/25 text-purple-300 shadow-sm' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> Whisk
            </button>
            <button
              onClick={() => { onSelectMode('flow'); if (!isDesktopView) onCloseMobile(); }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium transition ${
                mode === 'flow' ? 'bg-teal-500/25 text-teal-300 shadow-sm' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Film className="w-3.5 h-3.5" /> Flow
            </button>
            <button
              onClick={() => { onSelectMode('gallery'); if (!isDesktopView) onCloseMobile(); }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium transition ${
                mode === 'gallery' ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" /> {galleryCount > 0 ? galleryCount : 'Saved'}
            </button>
          </div>
        </div>

        <div className="mt-3.5 px-3">
          <div className="px-2 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center justify-between">
            <span className="flex items-center gap-1"><Sparkles className="w-3 h-3 text-[#C084FC]" /> Personas</span>
            <button onClick={() => { onOpenSettings(); if (!isDesktopView) onCloseMobile(); }} className="text-[10px] text-[#38BDF8] hover:underline">+ Custom</button>
          </div>
          <div className="flex flex-wrap gap-1.5 px-1">
            {allGems.map((gem) => (
              <button
                key={gem.id}
                onClick={() => { onSelectGem(gem.id); onSelectMode('chat'); if (!isDesktopView) onCloseMobile(); }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition border ${
                  activeGemId === gem.id && mode === 'chat'
                    ? 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/45'
                    : darkMode ? 'bg-white/5 border-white/10 text-zinc-400 hover:text-white' : 'bg-white border-zinc-200 text-zinc-600'
                }`}
              >
                {gem.badge}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 px-3">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs ${darkMode ? 'bg-[#07090F]/80 border-white/10' : 'bg-white border-zinc-200'}`}>
            <Search className="w-3.5 h-3.5 text-zinc-500" />
            <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search history..." className="w-full bg-transparent outline-none text-xs" />
          </div>
        </div>

        <div className="mt-3 px-3 flex-1 overflow-y-auto">
          <div className="px-2 mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Recent</div>
          {filteredSessions.length === 0 ? (
            <p className="px-2 text-xs text-zinc-500">No conversations yet.</p>
          ) : (
            <div className="space-y-1">
              {filteredSessions.map((session) => {
                const isActive = mode === 'chat' && session.id === activeSessionId;
                return (
                  <div
                    key={session.id}
                    className={`group flex items-center gap-2 px-3 py-2 rounded-xl text-sm cursor-pointer transition ${
                      isActive ? 'bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30' : darkMode ? 'hover:bg-white/5 text-zinc-300' : 'hover:bg-zinc-200/70 text-zinc-700'
                    }`}
                    onClick={() => { onSelectMode('chat'); onSelectSession(session.id); if (!isDesktopView) onCloseMobile(); }}
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="truncate flex-1 text-xs">{session.title}</span>
                    <button onClick={(e) => { e.stopPropagation(); onTogglePinSession(session.id); }} className={`p-1 rounded ${session.pinned ? 'text-[#38BDF8]' : 'opacity-40 group-hover:opacity-100'}`}><Pin className="w-3 h-3" /></button>
                    <button onClick={(e) => { e.stopPropagation(); onDeleteSession(session.id); }} className="opacity-40 group-hover:opacity-100 p-1 rounded hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className={`p-3 border-t space-y-2 ${darkMode ? 'border-white/10' : 'border-zinc-200'}`}>
          <div className="flex items-center gap-2">
            <button onClick={() => { onOpenSettings(); if (!isDesktopView) onCloseMobile(); }} className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${darkMode ? 'bg-white/5 hover:bg-white/10' : 'hover:bg-zinc-200/80'}`}>
              <Settings className="w-4 h-4 text-[#38BDF8]" /> Settings &amp; APIs
            </button>
            <button onClick={onToggleDarkMode} className={`p-2 rounded-xl transition ${darkMode ? 'bg-white/5 hover:bg-white/10' : 'hover:bg-zinc-200/80'}`}>
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          {user ? (
            <div className={`flex items-center gap-2.5 p-2 rounded-2xl border border-white/10 ${darkMode ? 'bg-[#07090F]/80' : 'bg-white'}`}>
              {user.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || 'User'} className="w-8 h-8 rounded-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-8 h-8 rounded-full gemini-sparkle-bg flex items-center justify-center text-white text-xs font-bold">
                  {(user.displayName || user.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate flex items-center gap-1">
                  {user.displayName || 'Google User'} <Cloud className="w-3 h-3 text-emerald-400 shrink-0" />
                </div>
                <div className="text-[10px] text-zinc-500 truncate">{user.email}</div>
              </div>
              <button onClick={onSignOut} title="Sign out" className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10"><LogOut className="w-4 h-4" /></button>
            </div>
          ) : (
            <button
              onClick={onSignIn}
              className="w-full py-2 px-3 rounded-xl bg-white text-zinc-950 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-zinc-200 transition"
            >
              <LogIn className="w-3.5 h-3.5" /> Sign in with Google
            </button>
          )}

          <div className="text-center text-[10px] tracking-wider uppercase text-zinc-500 pt-0.5">
            TriFlow AI • <span className="font-semibold text-[#38BDF8]">NAHIM</span>
          </div>
        </div>
      </aside>
    </>
  );
                                                           }
