import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Menu, KeyRound, Smartphone, Monitor } from 'lucide-react';
import { signOutUser, subscribeToAuth } from './lib/firebase';
import { isBackendConfigured } from './services/gemini';
import {
  AppMode,
  ChatMessage,
  ChatSession,
  ImageAttachment,
  WhiskGeneration,
} from './types';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { ChatView } from './components/ChatView';
import { WhiskStudio } from './components/WhiskStudio';
import { SettingsModal } from './components/SettingsModal';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [mode, setMode] = useState<AppMode>('chat');
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>(
    () => (localStorage.getItem('gemini_view_mode') as 'mobile' | 'desktop') || 'mobile'
  );
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const [sidebarOpen, setSidebarOpen] = useState(() => viewMode === 'desktop');
  const [darkMode, setDarkMode] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [apiKey, setApiKey] = useState(
    () =>
      localStorage.getItem('gemini_api_key') ||
      import.meta.env.VITE_GEMINI_API_KEY ||
      ''
  );
  const [chatModel, setChatModel] = useState('gemini-3.5-flash-lite');
  const [imageModel, setImageModel] = useState('gemini-nano-banana-2.1');

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [whiskHistory, setWhiskHistory] = useState<WhiskGeneration[]>([]);
  const [incomingWhiskImage, setIncomingWhiskImage] =
    useState<ImageAttachment | null>(null);

  const isDesktopView = viewMode === 'desktop';
  const desktopZoom =
    isDesktopView && viewportWidth < 900
      ? Math.max(0.42, Number((viewportWidth / 960).toFixed(2)))
      : 1;

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const unsub = subscribeToAuth((firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = CapApp.addListener('backButton', () => {
      if (settingsOpen) {
        setSettingsOpen(false);
      } else if (!isDesktopView && sidebarOpen) {
        setSidebarOpen(false);
      } else if (mode === 'whisk') {
        setMode('chat');
      } else {
        CapApp.exitApp();
      }
    });
    return () => {
      listener.then((l) => l.remove());
    };
  }, [mode, settingsOpen, sidebarOpen, isDesktopView]);

  useEffect(() => {
    if (!user) {
      setSessions([]);
      setWhiskHistory([]);
      setActiveSessionId(null);
      return;
    }

    try {
      const savedChats = localStorage.getItem(`gemini_chats_${user.uid}`);
      if (savedChats) {
        const parsed: ChatSession[] = JSON.parse(savedChats);
        setSessions(parsed);
        if (parsed.length > 0) setActiveSessionId(parsed[0].id);
      }
      const savedWhisk = localStorage.getItem(`gemini_whisk_${user.uid}`);
      if (savedWhisk) {
        setWhiskHistory(JSON.parse(savedWhisk));
      }
    } catch {
      // ignore corrupted storage
    }
  }, [user]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const toggleViewMode = () => {
    const next = viewMode === 'mobile' ? 'desktop' : 'mobile';
    setViewMode(next);
    localStorage.setItem('gemini_view_mode', next);
    setSidebarOpen(next === 'desktop');
  };

  const persistSessions = (next: ChatSession[]) => {
    setSessions(next);
    if (user) {
      localStorage.setItem(`gemini_chats_${user.uid}`, JSON.stringify(next));
    }
  };

  const handleSaveApiKey = (nextKey: string) => {
    setApiKey(nextKey);
    if (nextKey) {
      localStorage.setItem('gemini_api_key', nextKey);
    } else {
      localStorage.removeItem('gemini_api_key');
    }
  };

  const handleNewChat = () => {
    setActiveSessionId(null);
  };

  const handleDeleteSession = (id: string) => {
    const next = sessions.filter((s) => s.id !== id);
    persistSessions(next);
    if (activeSessionId === id) {
      setActiveSessionId(next[0]?.id ?? null);
    }
  };

  const handleUpdateMessages = (
    messages: ChatMessage[],
    firstPrompt?: string
  ) => {
    if (!activeSessionId) {
      const newSession: ChatSession = {
        id: crypto.randomUUID(),
        title: (firstPrompt || 'New Chat').slice(0, 42),
        messages,
        updatedAt: Date.now(),
      };
      setActiveSessionId(newSession.id);
      persistSessions([newSession, ...sessions]);
      return;
    }

    const next = sessions.map((s) =>
      s.id === activeSessionId
        ? { ...s, messages, updatedAt: Date.now() }
        : s
    );
    persistSessions(next);
  };

  const handleSaveWhiskGeneration = (gen: WhiskGeneration) => {
    const next = [gen, ...whiskHistory].slice(0, 18);
    setWhiskHistory(next);
    if (user) {
      try {
        localStorage.setItem(`gemini_whisk_${user.uid}`, JSON.stringify(next));
      } catch {
        // quota exceeded
      }
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#131314] flex items-center justify-center text-zinc-400 text-sm">
        Loading Gemini &amp; Whisk...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? null;

  return (
    <div
      style={
        desktopZoom !== 1
          ? ({
              zoom: desktopZoom,
              height: `${100 / desktopZoom}vh`,
            } as React.CSSProperties)
          : undefined
      }
      className={`h-screen flex overflow-hidden ${
        isDesktopView && viewportWidth < 900 ? 'min-w-[960px]' : ''
      } ${darkMode ? 'bg-[#131314] text-[#E3E3E3]' : 'bg-white text-zinc-900'}`}
    >
      <Sidebar
        isOpen={sidebarOpen}
        isDesktopView={isDesktopView}
        onCloseMobile={() => setSidebarOpen(false)}
        user={user}
        mode={mode}
        onSelectMode={setMode}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={setActiveSessionId}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
        onOpenSettings={() => setSettingsOpen(true)}
        onSignOut={signOutUser}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />

      <main className="flex-1 flex flex-col min-w-0">
        <header
          className={`h-14 px-4 flex items-center justify-between border-b shrink-0 ${
            darkMode ? 'border-[#333537]/60' : 'border-zinc-200'
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen((o) => !o)}
              className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition"
              title="Toggle sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display font-medium text-base">
              {mode === 'whisk' ? 'Whisk Studio' : 'Gemini'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleViewMode}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 transition ${
                isDesktopView
                  ? 'bg-[#8AB4F8]/20 text-[#8AB4F8] border-[#8AB4F8]/50'
                  : darkMode
                  ? 'border-[#333537] text-zinc-300 hover:bg-white/10'
                  : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
              }`}
              title="Switch Mobile / Desktop mode"
            >
              {isDesktopView ? (
                <>
                  <Monitor className="w-3.5 h-3.5" />
                  Desktop
                </>
              ) : (
                <>
                  <Smartphone className="w-3.5 h-3.5" />
                  Mobile
                </>
              )}
            </button>

            {!isBackendConfigured && !apiKey && (
              <button
                onClick={() => setSettingsOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-medium flex items-center gap-1.5 hover:bg-amber-500/25 transition"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Add API Key
              </button>
            )}
          </div>
        </header>

        {mode === 'chat' ? (
          <ChatView
            user={user}
            apiKey={apiKey}
            chatModel={chatModel}
            imageModel={imageModel}
            onChangeChatModel={setChatModel}
            session={activeSession}
            onUpdateMessages={handleUpdateMessages}
            onOpenWhiskWithImage={(img) => {
              setIncomingWhiskImage(img);
              setMode('whisk');
            }}
            onSwitchToWhisk={() => setMode('whisk')}
            darkMode={darkMode}
            isDesktopView={isDesktopView}
          />
        ) : (
          <WhiskStudio
            apiKey={apiKey}
            imageModel={imageModel}
            onChangeImageModel={setImageModel}
            history={whiskHistory}
            onSaveGeneration={handleSaveWhiskGeneration}
            incomingImage={incomingWhiskImage}
            onClearIncomingImage={() => setIncomingWhiskImage(null)}
            darkMode={darkMode}
            isDesktopView={isDesktopView}
          />
        )}
      </main>

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={apiKey}
        onSaveApiKey={handleSaveApiKey}
        chatModel={chatModel}
        onChangeChatModel={setChatModel}
        imageModel={imageModel}
        onChangeImageModel={setImageModel}
      />
    </div>
  );
        }
