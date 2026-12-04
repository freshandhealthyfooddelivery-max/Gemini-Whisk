import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Menu, Smartphone, Monitor, Download, Layers, ZoomIn, Film } from 'lucide-react';
import { signInWithGoogle, signOutUser, subscribeToAuth } from './lib/firebase';
import {
  deleteChatSessionFromCloud, deleteWhiskGenerationFromCloud,
  loadChatSessionsFromCloud, loadWhiskFromCloud,
  syncChatSessionToCloud, syncWhiskGenerationToCloud,
} from './lib/backup';
import { BUILTIN_GEMS } from './services/gemini';
import { downloadImage } from './utils/image';
import {
  AppMode, AspectRatio, ChatMessage, ChatSession, CustomGem, FlowGeneration,
  ImageAttachment, RealismStyle, ResolutionTier, WhiskGeneration,
} from './types';
import { Sidebar } from './components/Sidebar';
import { ChatView } from './components/ChatView';
import { WhiskStudio } from './components/WhiskStudio';
import { FlowStudio } from './components/FlowStudio';
import { SettingsModal } from './components/SettingsModal';
import { ImageLightbox, LightboxItem } from './components/ImageLightbox';
import { TriFlowLogo } from './components/TriFlowLogo';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<AppMode>('chat');
  const [activeGemId, setActiveGemId] = useState<string>('default');
  const [customGems, setCustomGems] = useState<CustomGem[]>(() => {
    try { return JSON.parse(localStorage.getItem('gemini_custom_gems') || '[]'); }
    catch { return []; }
  });

  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>(
    () => (localStorage.getItem('gemini_view_mode') as 'mobile' | 'desktop') || 'mobile'
  );
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const [sidebarOpen, setSidebarOpen] = useState(() => viewMode === 'desktop');
  const [darkMode, setDarkMode] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<LightboxItem | null>(null);

  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || import.meta.env.VITE_GEMINI_API_KEY || '');
  const [chatModel, setChatModel] = useState('auto');
  const [imageModel, setImageModel] = useState('auto');
  const [resolutionTier, setResolutionTier] = useState<ResolutionTier>('FHD');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
  const [realismMode, setRealismMode] = useState<RealismStyle>('candid');
  const [cameraPreset, setCameraPreset] = useState('auto');
  const [seedInput, setSeedInput] = useState('');
  const [lockSeed, setLockSeed] = useState(false);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [whiskHistory, setWhiskHistory] = useState<WhiskGeneration[]>([]);
  const [flowHistory, setFlowHistory] = useState<FlowGeneration[]>([]);
  const [incomingWhiskImage, setIncomingWhiskImage] = useState<ImageAttachment | null>(null);
  const [incomingFlowImage, setIncomingFlowImage] = useState<ImageAttachment | null>(null);

  const storageUid = user?.uid || 'guest';
  const allGems = useMemo(() => [...BUILTIN_GEMS, ...customGems], [customGems]);
  const activeGem = allGems.find((g) => g.id === activeGemId) || BUILTIN_GEMS[0];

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
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = CapApp.addListener('backButton', () => {
      if (lightboxItem) setLightboxItem(null);
      else if (settingsOpen) setSettingsOpen(false);
      else if (!isDesktopView && sidebarOpen) setSidebarOpen(false);
      else if (mode !== 'chat') setMode('chat');
      else CapApp.exitApp();
    });
    return () => { listener.then((l) => l.remove()); };
  }, [lightboxItem, mode, settingsOpen, sidebarOpen, isDesktopView]);

  useEffect(() => {
    let localChats: ChatSession[] = [];
    let localWhisk: WhiskGeneration[] = [];
    try {
      const savedChats = localStorage.getItem(`gemini_chats_${storageUid}`);
      if (savedChats) localChats = JSON.parse(savedChats);
      const savedWhisk = localStorage.getItem(`gemini_whisk_${storageUid}`);
      if (savedWhisk) localWhisk = JSON.parse(savedWhisk);
    } catch { /* ignore */ }

    setSessions(localChats);
    setActiveSessionId(localChats[0]?.id ?? null);
    setWhiskHistory(localWhisk);

    if (!user) return;

    (async () => {
      const [cloudChats, cloudWhisk] = await Promise.all([
        loadChatSessionsFromCloud(user.uid),
        loadWhiskFromCloud(user.uid),
      ]);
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
  }, [user, storageUid]);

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
    try { localStorage.setItem(`gemini_chats_${storageUid}`, JSON.stringify(next)); } catch { /* ignore */ }
    if (user && changedSession) syncChatSessionToCloud(user.uid, changedSession);
  };

  const handleSaveApiKey = (nextKey: string) => {
    setApiKey(nextKey);
    if (nextKey) localStorage.setItem('gemini_api_key', nextKey);
    else localStorage.removeItem('gemini_api_key');
  };

  const handleAddCustomGem = (gem: CustomGem) => {
    const next = [...customGems, gem];
    setCustomGems(next);
    localStorage.setItem('gemini_custom_gems', JSON.stringify(next));
    setActiveGemId(gem.id);
  };

  const handleDeleteCustomGem = (id: string) => {
    const next = customGems.filter((g) => g.id !== id);
    setCustomGems(next);
    localStorage.setItem('gemini_custom_gems', JSON.stringify(next));
    if (activeGemId === id) setActiveGemId('default');
  };

  const handleNewChat = (gemId?: string) => {
    if (gemId) setActiveGemId(gemId);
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
      const newSession: ChatSession = { id: crypto.randomUUID(), title: (firstPrompt || 'New Chat').slice(0, 42), messages, updatedAt: Date.now(), gemId: activeGemId };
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
    try { localStorage.setItem(`gemini_whisk_${storageUid}`, JSON.stringify(next)); } catch { /* ignore */ }
    if (user) syncWhiskGenerationToCloud(user.uid, gen);
  };

  const handleDeleteWhiskGeneration = (id: string) => {
    const next = whiskHistory.filter((w) => w.id !== id);
    setWhiskHistory(next);
    try { localStorage.setItem(`gemini_whisk_${storageUid}`, JSON.stringify(next)); } catch { /* ignore */ }
    if (user) deleteWhiskGenerationFromCloud(user.uid, id);
  };

  const handleCloudSyncNow = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    await Promise.all([
      ...sessions.map((s) => syncChatSessionToCloud(user.uid, s)),
      ...whiskHistory.map((w) => syncWhiskGenerationToCloud(user.uid, w)),
    ]);
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify({ sessions, whiskHistory, customGems }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `triflow-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (file: File) => {
    const parsed = JSON.parse(await file.text()) as { sessions?: ChatSession[]; whiskHistory?: WhiskGeneration[]; customGems?: CustomGem[] };
    if (parsed.sessions) {
      setSessions(parsed.sessions);
      localStorage.setItem(`gemini_chats_${storageUid}`, JSON.stringify(parsed.sessions));
    }
    if (parsed.whiskHistory) {
      setWhiskHistory(parsed.whiskHistory);
      localStorage.setItem(`gemini_whisk_${storageUid}`, JSON.stringify(parsed.whiskHistory));
    }
    if (parsed.customGems) {
      setCustomGems(parsed.customGems);
      localStorage.setItem('gemini_custom_gems', JSON.stringify(parsed.customGems));
    }
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? null;

  return (
    <div
      style={desktopZoom !== 1 ? ({ zoom: desktopZoom, height: `${100 / desktopZoom}vh` } as React.CSSProperties) : undefined}
      className={`relative h-screen flex overflow-hidden ${isDesktopView && viewportWidth < 900 ? 'min-w-[960px]' : ''} ${darkMode ? 'bg-[#07090F] text-[#ECEFF6]' : 'bg-[#F4F7FB] text-zinc-900'}`}
    >
      {/* Ambient Aurora Mesh Background */}
      {darkMode && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
          <div className="absolute -top-36 -left-24 w-96 h-96 rounded-full bg-[#38BDF8]/12 blur-[110px]" />
          <div className="absolute top-1/3 -right-28 w-96 h-96 rounded-full bg-[#A855F7]/12 blur-[120px]" />
          <div className="absolute -bottom-36 left-1/3 w-96 h-96 rounded-full bg-[#2DD4BF]/10 blur-[115px]" />
        </div>
      )}

      <Sidebar
        isOpen={sidebarOpen} isDesktopView={isDesktopView} onCloseMobile={() => setSidebarOpen(false)}
        user={user} mode={mode} onSelectMode={setMode} sessions={sessions} activeSessionId={activeSessionId}
        onSelectSession={(id) => { setActiveSessionId(id); const found = sessions.find((s) => s.id === id); if (found?.gemId) setActiveGemId(found.gemId); }}
        onNewChat={handleNewChat} onDeleteSession={handleDeleteSession} onTogglePinSession={handleTogglePinSession}
        allGems={allGems} activeGemId={activeGemId} onSelectGem={setActiveGemId}
        onOpenSettings={() => setSettingsOpen(true)}
        onSignIn={() => { signInWithGoogle().catch(() => {}); }}
        onSignOut={signOutUser}
        darkMode={darkMode} onToggleDarkMode={() => setDarkMode((d) => !d)} galleryCount={galleryItems.length + flowHistory.length}
      />

      <main className="relative z-10 flex-1 flex flex-col min-w-0">
        <header className={`safe-top min-h-[62px] px-4 pb-2 flex items-center justify-between border-b shrink-0 ${darkMode ? 'triflow-glass border-white/10' : 'bg-white/80 backdrop-blur-xl border-zinc-200'}`}>
          <div className="flex items-center gap-2.5">
            <button onClick={() => setSidebarOpen((o) => !o)} className="p-2 rounded-xl hover:bg-white/10 transition"><Menu className="w-5 h-5" /></button>
            <TriFlowLogo className="w-8 h-8 drop-shadow-[0_0_10px_rgba(56,189,248,0.35)]" />
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-base tracking-tight gemini-gradient-text">
                {mode === 'whisk' ? 'TriFlow • Whisk' : mode === 'flow' ? 'TriFlow • Flow' : mode === 'gallery' ? 'TriFlow • Gallery' : 'TriFlow AI'}
              </span>
              <span className="hidden sm:inline-block text-[9px] font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-400">
                Studio
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={toggleViewMode} className={`px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 transition ${isDesktopView ? 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/45' : darkMode ? 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10' : 'border-zinc-300 text-zinc-700'}`}>
              {isDesktopView ? <><Monitor className="w-3.5 h-3.5" /> Desktop</> : <><Smartphone className="w-3.5 h-3.5" /> Mobile</>}
            </button>
          </div>
        </header>

        {mode === 'chat' && (
          <ChatView
            user={user} apiKey={apiKey} chatModel={chatModel} imageModel={imageModel}
            resolutionTier={resolutionTier} aspectRatio={aspectRatio} realismMode={realismMode}
            cameraPreset={cameraPreset} seedInput={seedInput} lockSeed={lockSeed}
            onChangeChatModel={setChatModel} onChangeImageModel={setImageModel}
            onChangeResolution={setResolutionTier} onChangeAspectRatio={setAspectRatio}
            onChangeRealismMode={setRealismMode} onChangeCameraPreset={setCameraPreset}
            onChangeSeedInput={setSeedInput} onChangeLockSeed={setLockSeed}
            session={activeSession} activeGem={activeGem}
            onUpdateMessages={handleUpdateMessages}
            onOpenWhiskWithImage={(img) => { setIncomingWhiskImage(img); setMode('whisk'); }}
            onOpenFlowWithImage={(img) => { setIncomingFlowImage(img); setMode('flow'); }}
            onOpenLightbox={setLightboxItem}
            onSwitchToWhisk={() => setMode('whisk')}
            onSwitchToFlow={() => setMode('flow')}
            darkMode={darkMode} isDesktopView={isDesktopView}
          />
        )}

        {mode === 'whisk' && (
          <WhiskStudio
            apiKey={apiKey} imageModel={imageModel} resolutionTier={resolutionTier}
            aspectRatio={aspectRatio} realismMode={realismMode} cameraPreset={cameraPreset}
            seedInput={seedInput} lockSeed={lockSeed}
            onChangeImageModel={setImageModel} onChangeResolution={setResolutionTier}
            onChangeAspectRatio={setAspectRatio} onChangeRealismMode={setRealismMode}
            onChangeCameraPreset={setCameraPreset} onChangeSeedInput={setSeedInput} onChangeLockSeed={setLockSeed}
            history={whiskHistory} onSaveGeneration={handleSaveWhiskGeneration} onDeleteGeneration={handleDeleteWhiskGeneration}
            incomingImage={incomingWhiskImage} onClearIncomingImage={() => setIncomingWhiskImage(null)}
            onSendToFlow={(img) => { setIncomingFlowImage(img); setMode('flow'); }}
            onOpenLightbox={setLightboxItem} darkMode={darkMode} isDesktopView={isDesktopView}
          />
        )}

        {mode === 'flow' && (
          <FlowStudio
            apiKey={apiKey}
            history={flowHistory}
            onSaveGeneration={(g) => setFlowHistory((prev) => [g, ...prev].slice(0, 20))}
            onDeleteGeneration={(id) => setFlowHistory((prev) => prev.filter((f) => f.id !== id))}
            incomingImage={incomingFlowImage}
            onClearIncomingImage={() => setIncomingFlowImage(null)}
            darkMode={darkMode}
          />
        )}

        {mode === 'gallery' && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 max-w-6xl w-full mx-auto space-y-6 safe-bottom">
            <h1 className="text-2xl font-semibold">Saved Creations ({galleryItems.length + flowHistory.length}) • <span className="gemini-gradient-text">TriFlow AI</span></h1>

            {flowHistory.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-sm font-medium text-teal-300 flex items-center gap-1.5"><Film className="w-4 h-4" /> Flow Videos ({flowHistory.length})</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {flowHistory.map((v) => (
                    <div key={v.id} className="rounded-2xl border border-white/10 triflow-card overflow-hidden">
                      <video src={v.videoUrl} controls className="w-full h-44 object-cover bg-black" />
                      <div className="p-2.5 text-xs truncate text-zinc-300">{v.prompt}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {galleryItems.length === 0 && flowHistory.length === 0 ? (
              <p className="text-sm text-zinc-500">No creations yet. Create photos or videos in Gemini, Whisk, or Flow!</p>
            ) : (
              <div className={`grid gap-4 ${isDesktopView ? 'grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'}`}>
                {galleryItems.map((item) => (
                  <div key={item.id} className={`rounded-2xl border overflow-hidden flex flex-col ${darkMode ? 'triflow-card border-white/10' : 'bg-white border-zinc-200'}`}>
                    <button onClick={() => setLightboxItem(item)} className="relative block w-full aspect-square group">
                      <img src={item.image.previewUrl} alt={item.title} className="w-full h-full object-cover" />
                      <span className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white"><ZoomIn className="w-3.5 h-3.5" /></span>
                    </button>
                    <div className="p-2.5 space-y-2 text-xs">
                      <div className="truncate text-zinc-300">{item.title}</div>
                      <div className="flex gap-1.5">
                        <button onClick={() => downloadImage(item.image, `triflow-${item.tier}.png`, item.tier)} className="flex-1 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center gap-1"><Download className="w-3 h-3" /> Save</button>
                        <button onClick={() => { setIncomingWhiskImage(item.image); setMode('whisk'); }} className="flex-1 py-1.5 rounded-xl bg-purple-500/20 text-purple-200 flex items-center justify-center gap-1"><Layers className="w-3 h-3" /> Whisk</button>
                        <button onClick={() => { setIncomingFlowImage(item.image); setMode('flow'); }} className="flex-1 py-1.5 rounded-xl bg-teal-500/20 text-teal-200 flex items-center justify-center gap-1"><Film className="w-3 h-3" /> Flow</button>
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
        realismMode={realismMode} onChangeRealismMode={setRealismMode}
        cameraPreset={cameraPreset} onChangeCameraPreset={setCameraPreset}
        customGems={customGems} onAddCustomGem={handleAddCustomGem} onDeleteCustomGem={handleDeleteCustomGem}
        stats={{ chats: sessions.length, images: galleryItems.length + flowHistory.length }}
        onCloudSyncNow={handleCloudSyncNow} onExportBackup={handleExportBackup} onImportBackup={handleImportBackup}
      />

      <ImageLightbox
        item={lightboxItem}
        onClose={() => setLightboxItem(null)}
        onUseSeed={(seed) => { setSeedInput(String(seed)); setLockSeed(true); }}
        onSendToWhisk={(img) => { setIncomingWhiskImage(img); setMode('whisk'); }}
      />
    </div>
  );
}
