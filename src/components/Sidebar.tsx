import React from 'react';
import { User } from 'firebase/auth';
import {
  Plus,
  MessageSquare,
  Layers,
  Settings,
  LogOut,
  Trash2,
  Sun,
  Moon,
  X,
} from 'lucide-react';
import { AppMode, ChatSession } from '../types';
import { GeminiSparkle } from './GeminiSparkle';

interface SidebarProps {
  isOpen: boolean;
  isDesktopView: boolean;
  onCloseMobile: () => void;
  user: User;
  mode: AppMode;
  onSelectMode: (mode: AppMode) => void;
  sessions: ChatSession[];
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
  onDeleteSession: (id: string) => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export function Sidebar({
  isOpen,
  isDesktopView,
  onCloseMobile,
  user,
  mode,
  onSelectMode,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  onOpenSettings,
  onSignOut,
  darkMode,
  onToggleDarkMode,
}: SidebarProps) {
  return (
    <>
      {!isDesktopView && isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`${
          isDesktopView
            ? isOpen
              ? 'static w-64 shrink-0 flex'
              : 'hidden'
            : `fixed lg:static inset-y-0 left-0 z-40 w-72 flex transition-transform duration-200 ${
                isOpen ? 'translate-x-0' : '-translate-x-full lg:hidden'
              }`
        } flex-col border-r ${
          darkMode
            ? 'bg-[#1E1F20] border-[#333537] text-[#E3E3E3]'
            : 'bg-[#F0F4F9] border-zinc-200 text-zinc-900'
        }`}
      >
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <GeminiSparkle className="w-6 h-6" />
            <span className="font-display font-semibold text-lg tracking-tight">
              Gemini
            </span>
          </div>
          {!isDesktopView && (
            <button
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="px-3 space-y-2">
          <button
            onClick={() => {
              onSelectMode('chat');
              onNewChat();
              if (!isDesktopView) onCloseMobile();
            }}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-medium transition ${
              darkMode
                ? 'bg-[#282A2C] hover:bg-[#333537] text-white'
                : 'bg-white hover:bg-zinc-100 text-zinc-900 shadow-sm'
            }`}
          >
            <Plus className="w-4 h-4 text-[#8AB4F8]" />
            New chat
          </button>

          <div
            className={`p-1 rounded-2xl grid grid-cols-2 gap-1 ${
              darkMode ? 'bg-[#131314]' : 'bg-zinc-200/70'
            }`}
          >
            <button
              onClick={() => {
                onSelectMode('chat');
                if (!isDesktopView) onCloseMobile();
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium transition ${
                mode === 'chat'
                  ? darkMode
                    ? 'bg-[#282A2C] text-white shadow'
                    : 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Chat
            </button>
            <button
              onClick={() => {
                onSelectMode('whisk');
                if (!isDesktopView) onCloseMobile();
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium transition ${
                mode === 'whisk'
                  ? 'gemini-sparkle-bg text-white shadow'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Whisk Studio
            </button>
          </div>
        </div>

        <div className="mt-5 px-3 flex-1 overflow-y-auto">
          <div className="px-2 mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Recent Chats
          </div>

          {sessions.length === 0 ? (
            <p className="px-2 text-xs text-zinc-500">No conversations yet.</p>
          ) : (
            <div className="space-y-1">
              {sessions.map((session) => {
                const isActive = mode === 'chat' && session.id === activeSessionId;
                return (
                  <div
                    key={session.id}
                    className={`group flex items-center gap-2 px-3 py-2 rounded-xl text-sm cursor-pointer transition ${
                      isActive
                        ? darkMode
                          ? 'bg-[#004A77]/50 text-[#C2E7FF]'
                          : 'bg-blue-100 text-blue-900'
                        : darkMode
                        ? 'hover:bg-[#282A2C] text-zinc-300'
                        : 'hover:bg-zinc-200/70 text-zinc-700'
                    }`}
                    onClick={() => {
                      onSelectMode('chat');
                      onSelectSession(session.id);
                      if (!isDesktopView) onCloseMobile();
                    }}
                  >
                    <MessageSquare className="w-4 h-4 shrink-0 opacity-70" />
                    <span className="truncate flex-1">{session.title}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSession(session.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:text-red-400 transition"
                      title="Delete chat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div
          className={`p-3 border-t space-y-2 ${
            darkMode ? 'border-[#333537]' : 'border-zinc-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenSettings}
              className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
                darkMode ? 'hover:bg-[#282A2C]' : 'hover:bg-zinc-200/80'
              }`}
            >
              <Settings className="w-4 h-4" />
              API &amp; Models
            </button>
            <button
              onClick={onToggleDarkMode}
              className={`p-2 rounded-xl transition ${
                darkMode ? 'hover:bg-[#282A2C]' : 'hover:bg-zinc-200/80'
              }`}
              title="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div
            className={`flex items-center gap-2.5 p-2 rounded-2xl ${
              darkMode ? 'bg-[#131314]' : 'bg-white'
            }`}
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'User'}
                className="w-8 h-8 rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-8 h-8 rounded-full gemini-sparkle-bg flex items-center justify-center text-white text-xs font-bold">
                {(user.displayName || user.email || 'U')[0].toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium truncate">
                {user.displayName || 'Google User'}
              </div>
              <div className="text-[10px] text-zinc-500 truncate">{user.email}</div>
            </div>
            <button
              onClick={onSignOut}
              title="Sign out"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <div className="text-center text-[10px] tracking-wider uppercase text-zinc-500 pt-1">
            Created by <span className="font-semibold text-[#8AB4F8]">NAHIM</span>
          </div>
        </div>
      </aside>
    </>
  );
            }
