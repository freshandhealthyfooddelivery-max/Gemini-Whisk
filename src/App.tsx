import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Menu, KeyRound, Smartphone, Monitor, Download, Layers } from 'lucide-react';
import { signOutUser, subscribeToAuth } from './lib/firebase';
import {
  deleteChatSessionFromCloud, deleteWhiskGenerationFromCloud,
  loadChatSessionsFromCloud, loadWhiskFromCloud,
  syncChatSessionToCloud, syncWhiskGenerationToCloud,
} from './lib/backup';
import { isBackendConfigured } from './services/gemini';
import { downloadImage } from './utils/image';
import { AppMode, AspectRatio, ChatMessage, ChatSession, GemId, ImageAttachment, ResolutionTier, WhiskGeneration } from './types';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { ChatView } from './components/ChatView';
import { WhiskStudio } from './components/WhiskStudio';
import { SettingsModal } from './components/SettingsModal';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [mode, setMode] = useState<AppMode>('chat');
  const [activeGem, setActiveGem] = useState<GemId>('default');
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>(
    () => (localStorage.getItem('gemini_view_mode') as 'mobile' | 'desktop') || 'mobile'
  );
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const [sidebarOpen, setSidebarOpen] = useState(() => viewMode === 'desktop');
  const [darkMode, setDarkMode] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || import.meta.env.VITE_GEMINI_API_KEY || '');
  const [chatModel, setChatModel] = useState('gemini-3.5-flash-lite');
  const [imageModel, setImageModel] = useState('flux-2-klein-4b');
  const [resolutionTier, setResolutionTier] = useState<ResolutionTier>('FHD');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [whiskHistory, setWhiskHistory] = useState<WhiskGeneration[]>([]);
  const [incomingWhiskImage, setIncomingWhiskImage] = useState<ImageAttachment | null>(null);

  const isDesktopView = viewMode === 'desktop';
  const desktopZoom = isDesktopView && viewportWidth < 900 ? Math.max(0.42, Number((viewportWidth / 960).toFixed(2))) : 1;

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
      if (settingsOpen) setSettingsOpen(false);
      else if (!isDesktopView && sidebarOpen) setSidebarOpen(false);
      else if (mode !== 'chat') setMode('chat');
      else CapApp.exitApp();
    });
    return () => { listener.then((l) => l.remove()); };
  }, [mode, settingsOpen, sidebarOpen, isDesktopView]);

  useEffect(() => {
    if (!user) { setSessions([]); setWhiskHistory([]); setActiveSessionId(null); return; }
    let localChats: ChatSession[] = [];
    let localWhisk: WhiskGeneration[] = [];
    try {
      const savedChats = localStorage.getItem(`gemini_chats_${user.uid}`);
      if (savedChats) localChats = JSON.parse(savedChats);
      const savedWhisk = localStorage.getItem(`gemini_whisk_${user.uid}`);
      if (savedWhisk) localWhisk = JSON.parse(savedWhisk);
    } catch { /* ignore */ }

    setSessions(localChats);
    if (localChats.length > 0) setActiveSessionId(localChats[0].id);
    setWhiskHistory(localWhisk);

    (async () => {
      const [cloudChats, cloudWhisk] = await Promise.all([loadChatSessionsFromCloud(user.uid), loadWhiskFromCloud(user.uid)]);
      if (cloudChats && cloudChats.length > 0) {
        const mergedMap = new Map<string, ChatSession>();
        [...localChats, ...cloudChats].forEach((c) => {
          const prev = mergedMap.get(c.id);
          if (!prev || c.updatedAt > prev.updatedAt) mergedMap.set(c.id, c);
        });
        const merged = Array.from(mergedMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);
        setSessions(merged);
        localStorage.setItem(`gemini_chats_${user.uid}`, JSON.stringify(merged));
      }
      if (cloudWhisk && cloudWhisk.length > 0) {
        const wMap = new Map<string, WhiskGeneration>();
        [...localWhisk, ...cloudWhisk].forEach((w) => wMap.set(w.id, w));
        const mergedW = Array.from(wMap.values()).sort((a, b) => b.createdAt - a.createdAt).slice(0, 30);
        setWhiskHistory(mergedW);
        try { localStorage.setItem(`gemini_whisk_${user.uid}`, JSON.stringify(mergedW)); } catch { /* ignore */ }
      }
    })();
  }, [user]);

  useEffect(() => {
    if (darkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [darkMode]);

  const galleryItems = useMemo(() => {
    const items: Array<{ id: string; image: ImageAttachment; title: string; seed?: number; tier: ResolutionTier; createdAt: number }> = [];
    whiskHistory.forEach((w) => items.push({ id: w.id, image: w.image, title: w.promptSummary, seed: w.seed, tier: w.resolutionTier || 'FHD', createdAt: w.createdAt }));
    sessions.forEach((s) => s.messages.forEach((m) => {
      if (m.role === 'model' && m.images?.length) {
        m.images.forEach((img, idx) => items.push({ id: `${m.id}_${idx}`, image: img, title: m.text || s.title, seed: m.seedUsed, tier: m.resolutionTier || 'FHD', createdAt: m.timestamp }));
      }
    }));
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }, [whiskHistory, sessions]);

  const toggleViewMode = () => {
    const next = viewMode === 'mobile' ? 'desktop' : 'mobile';
    setViewMode(next);
    localStorage.setItem('gemini_view_mode', next);
    setSidebarOpen(next === 'desktop');
  };

  const persistSessions = (next: ChatSession[], changedSession?: ChatSession) => {
    setSessions(next);
    if (user) {
      try { localStorage.setItem(`gemini_chats_${user.uid}`, JSON.stringify(next)); } catch { /* ignore */ }
      if (changedSession) syncChatSessionToCloud(user.uid, changedSession);
    }
  };

  const handleSaveApiKey = (nextKey: string) => {
    setApiKey(nextKey);
    if (nextKey) localStorage.setItem('gemini_api_key', nextKey);
    else localStorage.removeItem('gemini_api_key');
  };

  const handleNewChat = (gemId?: GemId) => {
    if (gemId) setActiveGem(gemId);
    setActiveSessionId(null);
  };

  const handleDeleteSession = (id: string) => {
    const next = sessions.filter((s) => s.id !== id);
    persistSessions(next);
    if (user) deleteChatSessionFromCloud(user.uid, id);
    if (activeSessionId === id) setActiveSessionId(next[0]?.id ?? null);
  };

  const handleTogglePinSession = (id: string) => {
    let updated: ChatSession | undefined;
    const next = sessions.map((s) => {
      if (s.id === id) { updated = { ...s, pinned: !s.pinned }; return updated; }
      return s;
    });
    persistSessions(next, updated);
  };

  const handleUpdateMessages = (messages: ChatMessage[], firstPrompt?: string) => {
    if (!activeSessionId) {
      const newSession: ChatSession = { id: crypto.randomUUID(), title: (firstPrompt || 'New Chat').slice(0, 42), messages, updatedAt: Date.now(), gemId: activeGem };
      setActiveSessionId(newSession.id);
      persistSessions([newSession, ...sessions], newSession);
      return;
    }
    let updatedSession: ChatSession | undefined;
    const next = sessions.map((s) => {
      if (s.id === activeSessionId) { updatedSession = { ...s, messages, updatedAt: Date.now() }; return updatedSession; }
      return s;
    });
    persistSessions(next, updatedSession);
  };

  const handleSaveWhiskGeneration = (gen: WhiskGeneration) => {
    const next = [gen, ...whiskHistory].slice(0, 30);
    setWhiskHistory(next);
    if (user) {
      try { localStorage.setItem(`gemini_whisk_${user.uid}`, JSON.stringify(next)); } catch { /* ignore */ }
      syncWhiskGenerationToCloud(user.uid, gen);
    }
  };

  const handleDeleteWhiskGeneration = (id: string) => {
    const next = whiskHistory.filter((w) => w.id !== id);
    setWhiskHistory(next);
    if (user) {
      try { localStorage.setItem(`gemini_whisk_${user.uid}`, JSON.stringify(next)); } catch { /* ignore */ }
      deleteWhiskGenerationFromCloud(user.uid, id);
    }
  };

  const handleCloudSyncNow = async () => {
    if (!user) return;
    await Promise.all([...sessions.map((s) => syncChatSessionToCloud(user.uid, s)), ...whiskHistory.map((w) => syncWhiskGenerationToCloud(user.uid, w))]);
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify({ sessions, whiskHistory }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gemini-whisk-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (file: File) => {
    const parsed = JSON.parse(await file.text()) as { sessions?: ChatSession[]; whiskHistory?: WhiskGeneration[] };
    if (parsed.sessions) {
      setSessions(parsed.sessions);
      if (user) localStorage.setItem(`gemini_chats_${user.uid}`, JSON.stringify(parsed.sessions));
    }
    if (parsed.whiskHistory) {
      setWhiskHistory(parsed.whiskHistory);
      if (user) localStorage.setItem(`gemini_whisk_${user.uid}`, JSON.stringify(parsed.whiskHistory));
    }
  };

  if (authLoading) return <div className="min-h-screen bg-[#131314] flex items-center justify-center text-zinc-400 text-sm">Loading Gemini &amp; Whisk...</div>;
  if (!user) return <AuthScreen />;

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? null;

  return (
    <div
      style={desktopZoom !== 1 ? ({ zoom: desktopZoom, height: `${100 / desktopZoom}vh` } as React.CSSProperties) : undefined}
      className={`h-screen flex overflow-hidden ${isDesktopView && viewportWidth < 900 ? 'min-w-[960px]' : ''} ${darkMode ? 'bg-[#131314] text-[#E3E3E3]' : 'bg-white text-zinc-900'}`}
    >
      <Sidebar
        isOpen={sidebarOpen} isDesktopView={isDesktopView} onCloseMobile={() => setSidebarOpen(false)}
        user={user} mode={mode} onSelectMode={setMode} sessions={sessions} activeSessionId={activeSessionId}
        onSelectSession={(id) => { setActiveSessionId(id); const found = sessions.find((s) => s.id === id); if (found?.gemId) setActiveGem(found.gemId); }}
        onNewChat={handleNewChat} onDeleteSession={handleDeleteSession} onTogglePinSession={handleTogglePinSession}
        activeGem={activeGem} onSelectGem={setActiveGem} onOpenSettings={() => setSettingsOpen(true)}
        onSignOut={signOutUser} darkMode={darkMode} onToggleDarkMode={() => setDarkMode((d) => !d)}
        galleryCount={galleryItems.length}
      />

      <main className="flex-1 flex flex-col min-w-0">
        <header className={`safe-top min-h-[64px] px-4 pb-2 flex items-center justify-between border-b shrink-0 ${darkMode ? 'border-[#333537]/60' : 'border-zinc-200'}`}>
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen((o) => !o)} className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition"><Menu className="w-5 h-5" /></button>
            <span className="font-display font-medium text-base">
              {mode === 'whisk' ? 'Whisk Studio' : mode === 'gallery' ? 'Gallery' : 'Gemini'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={toggleViewMode} className={`px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 transition ${isDesktopView ? 'bg-[#8AB4F8]/20 text-[#8AB4F8] border-[#8AB4F8]/50' : darkMode ? 'border-[#333537] text-zinc-300' : 'border-zinc-300 text-zinc-700'}`}>
              {isDesktopView ? <><Monitor className="w-3.5 h-3.5" /> Desktop</> : <><Smartphone className="w-3.5 h-3.5" /> Mobile</>}
            </button>
            {!isBackendConfigured && !apiKey && (
              <button onClick={() => setSettingsOpen(true)} className="px-3.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-medium flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> Add Key
              </button>
            )}
          </div>
        </header>

        {mode === 'chat' && (
          <ChatView
            user={user} apiKey={apiKey} chatModel={chatModel} imageModel={imageModel}
            resolutionTier={resolutionTier} aspectRatio={aspectRatio}
            onChangeChatModel={setChatModel} onChangeImageModel={setImageModel}
            onChangeResolution={setResolutionTier} onChangeAspectRatio={setAspectRatio}
            session={activeSession} activeGem={activeGem} onUpdateMessages={handleUpdateMessages}
            onOpenWhiskWithImage={(img) => { setIncomingWhiskImage(img); setMode('whisk'); }}
            onSwitchToWhisk={() => setMode('whisk')} darkMode={darkMode} isDesktopView={isDesktopView}
          />
        )}

        {mode === 'whisk' && (
          <WhiskStudio
            apiKey={apiKey} imageModel={imageModel} resolutionTier={resolutionTier} aspectRatio={aspectRatio}
            onChangeImageModel={setImageModel} onChangeResolution={setResolutionTier} onChangeAspectRatio={setAspectRatio}
            history={whiskHistory} onSaveGeneration={handleSaveWhiskGeneration} onDeleteGeneration={handleDeleteWhiskGeneration}
            incomingImage={incomingWhiskImage} onClearIncomingImage={() => setIncomingWhiskImage(null)}
            darkMode={darkMode} isDesktopView={isDesktopView}
          />
        )}

        {mode === 'gallery' && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 max-w-6xl w-full mx-auto space-y-4 safe-bottom">
            <h1 className="text-2xl font-semibold">All Creations ({galleryItems.length}) • <span className="gemini-gradient-text">NAHIM</span></h1>
            {galleryItems.length === 0 ? (
              <p className="text-sm text-zinc-500">No images generated yet. Create one in Gemini Chat or Whisk Studio!</p>
            ) : (
              <div className={`grid gap-4 ${isDesktopView ? 'grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'}`}>
                {galleryItems.map((item) => (
                  <div key={item.id} className={`rounded-2xl border overflow-hidden flex flex-col ${darkMode ? 'bg-[#1E1F20] border-[#333537]' : 'bg-white border-zinc-200'}`}>
                    <img src={item.image.previewUrl} alt={item.title} className="w-full aspect-square object-cover" />
                    <div className="p-2.5 space-y-2 text-xs">
                      <div className="truncate text-zinc-300">{item.title}</div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300">{item.tier}</span>
                        {item.seed !== undefined && <span className="text-[10px] text-zinc-500">Seed: {item.seed}</span>}
                      </div>
                      <div className="flex gap-1.5">
                        <button onClick={() => downloadImage(item.image, `nahim-${item.tier}.png`, item.tier)} className="flex-1 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center gap-1"><Download className="w-3 h-3" /> Save</button>
                        <button onClick={() => { setIncomingWhiskImage(item.image); setMode('whisk'); }} className="flex-1 py-1.5 rounded-xl bg-purple-500/20 text-purple-200 flex items-center justify-center gap-1"><Layers className="w-3 h-3" /> Whisk</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      <SettingsModal
        isOpen={settingsOpen} onClose={() => setSettingsOpen(false)}
        apiKey={apiKey} onSaveApiKey={handleSaveApiKey}
        chatModel={chatModel} onChangeChatModel={setChatModel}
        imageModel={imageModel} onChangeImageModel={setImageModel}
        resolutionTier={resolutionTier} onChangeResolution={setResolutionTier}
        aspectRatio={aspectRatio} onChangeAspectRatio={setAspectRatio}
        onCloudSyncNow={handleCloudSyncNow} onExportBackup={handleExportBackup} onImportBackup={handleImportBackup}
      />
    </div>
  );
}
