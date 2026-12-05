import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Menu, Smartphone, Monitor, Download, Layers, ZoomIn, Film } from 'lucide-react';
import { signInWithGoogle, signOutUser, subscribeToAuth } from './lib/firebase';
import { backupBase64ToGoogleDrive, backupImageToGoogleDrive } from './lib/googleDrive';
import {
  loadChatsFromDB, loadFlowFromDB, loadUserPrefs, loadWhiskFromDB,
  saveChatsToDB, saveFlowToDB, saveUserPrefs, saveWhiskToDB,
} from './lib/storage';
import { BUILTIN_GEMS } from './services/gemini';
import { downloadImage } from './utils/image';
import {
  AppMode, ChatMessage, ChatSession, CustomGem, FlowGeneration,
  ImageAttachment, ResolutionTier, UserPreferences, WhiskGeneration,
} from './types';
import { Sidebar } from './components/Sidebar';
import { ChatView } from './components/ChatView';
import { WhiskStudio } from './components/WhiskStudio';
import { FlowStudio } from './components/FlowStudio';
import { SettingsModal } from './components/SettingsModal';
import { ImageLightbox, LightboxItem } from './components/ImageLightbox';
import { TriFlowLogo } from './components/TriFlowLogo';

async function blobUrlToDataUrl(url: string): Promise<{ base64: string; mimeType: string; dataUrl: string } | null> {
  if (!url.startsWith('blob:')) return null;
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const mimeType = blob.type || 'video/webm';
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Blob read failed'));
      reader.readAsDataURL(blob);
    });
    return { base64: dataUrl.split(',')[1] || '', mimeType, dataUrl };
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<AppMode>('chat');
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadUserPrefs());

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
  const [driveStatusMsg, setDriveStatusMsg] = useState<string>('');

  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || import.meta.env.VITE_GEMINI_API_KEY || '');

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(prefs.activeSessionId);
  const [whiskHistory, setWhiskHistory] = useState<WhiskGeneration[]>([]);
  const [flowHistory, setFlowHistory] = useState<FlowGeneration[]>([]);
  const [incomingWhiskImage, setIncomingWhiskImage] = useState<ImageAttachment | null>(null);
  const [incomingFlowImage, setIncomingFlowImage] = useState<ImageAttachment | null>(null);

  const sessionsRef = useRef<ChatSession[]>([]);
  const activeSessionIdRef = useRef<string | null>(prefs.activeSessionId);
  const userChangedSessionRef = useRef(false);

  useEffect(() => { sessionsRef.current = sessions; }, [sessions]);
  useEffect(() => { activeSessionIdRef.current = activeSessionId; }, [activeSessionId]);

  const updatePrefs = (patch: Partial<UserPreferences>) => {
    setPrefs((prev) => saveUserPrefs({ ...prev, ...patch }));
  };

  const storageUid = user?.uid || 'guest';
  const allGems = useMemo(() => [...BUILTIN_GEMS, ...customGems], [customGems]);
  const activeGem = allGems.find((g) => g.id === prefs.activeGemId) || BUILTIN_GEMS[0];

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

  // IndexedDB থেকে তৈরি হওয়া চ্যাট, ছবি ও ভিডিও লোড (কোনোদিন রিলোড বা নতুন করে তৈরি হবে না)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [dbChats, dbWhisk, dbFlow] = await Promise.all([
        loadChatsFromDB(storageUid),
        loadWhiskFromDB(storageUid),
        loadFlowFromDB(storageUid),
      ]);
      if (cancelled) return;

      sessionsRef.current = dbChats;
      setSessions(dbChats);
      setWhiskHistory(dbWhisk);
      setFlowHistory(dbFlow);

      if (!userChangedSessionRef.current) {
        const savedId = loadUserPrefs().activeSessionId;
        const matched = savedId && dbChats.some((s) => s.id === savedId) ? savedId : (dbChats[0]?.id ?? null);
        activeSessionIdRef.current = matched;
        setActiveSessionId(matched);
      }
    })();
    return () => { cancelled = true; };
  }, [storageUid]);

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

  const handleSaveApiKey = (nextKey: string) => {
    setApiKey(nextKey);
    if (nextKey) localStorage.setItem('gemini_api_key', nextKey);
    else localStorage.removeItem('gemini_api_key');
  };

  const handleAddCustomGem = (gem: CustomGem) => {
    const next = [...customGems, gem];
    setCustomGems(next);
    localStorage.setItem('gemini_custom_gems', JSON.stringify(next));
    updatePrefs({ activeGemId: gem.id });
  };

  const handleDeleteCustomGem = (id: string) => {
    const next = customGems.filter((g) => g.id !== id);
    setCustomGems(next);
    localStorage.setItem('gemini_custom_gems', JSON.stringify(next));
    if (prefs.activeGemId === id) updatePrefs({ activeGemId: 'default' });
  };

  const handleNewChat = (gemId?: string) => {
    userChangedSessionRef.current = true;
    if (gemId) updatePrefs({ activeGemId: gemId, activeSessionId: null });
    else updatePrefs({ activeSessionId: null });
    activeSessionIdRef.current = null;
    setActiveSessionId(null);
  };

  const handleSelectSession = (id: string) => {
    userChangedSessionRef.current = true;
    activeSessionIdRef.current = id;
    setActiveSessionId(id);
    const found = sessionsRef.current.find((s) => s.id === id);
    updatePrefs({
      activeSessionId: id,
      ...(found?.gemId ? { activeGemId: found.gemId } : {}),
    });
  };

  const handleDeleteSession = (id: string) => {
    const next = sessionsRef.current.filter((s) => s.id !== id);
    sessionsRef.current = next;
    setSessions(next);
    saveChatsToDB(storageUid, next);
    if (activeSessionIdRef.current === id) {
      const fallback = next[0]?.id ?? null;
      activeSessionIdRef.current = fallback;
      setActiveSessionId(fallback);
      updatePrefs({ activeSessionId: fallback });
    }
  };

  const handleTogglePinSession = (id: string) => {
    const next = sessionsRef.current.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s));
    sessionsRef.current = next;
    setSessions(next);
    saveChatsToDB(storageUid, next);
  };

  // Stale Closure মুক্ত: সবসময় সঠিক সেশনেই ছবি ও টেক্সট আপডেট হবে
  const handleUpdateMessages = (messages: ChatMessage[], firstPrompt?: string) => {
    const currentId = activeSessionIdRef.current;
    if (!currentId) {
      const newSession: ChatSession = {
        id: crypto.randomUUID(),
        title: (firstPrompt || 'New Chat').slice(0, 42),
        messages,
        updatedAt: Date.now(),
        gemId: prefs.activeGemId,
      };
      activeSessionIdRef.current = newSession.id;
      setActiveSessionId(newSession.id);
      updatePrefs({ activeSessionId: newSession.id });
      const next = [newSession, ...sessionsRef.current];
      sessionsRef.current = next;
      setSessions(next);
      saveChatsToDB(storageUid, next);
      return;
    }

    const next = sessionsRef.current.map((s) =>
      s.id === currentId ? { ...s, messages, updatedAt: Date.now() } : s
    );
    sessionsRef.current = next;
    setSessions(next);
    saveChatsToDB(storageUid, next);
  };

  // সরাসরি Google Drive-এ অটো-ব্যাকআপ (অন্য কোথাও যাবে না)
  const autoBackupImagesToDrive = async (images: ImageAttachment[], prefix: string) => {
    if (!prefs.googleDriveAutoBackup) return;
    for (let i = 0; i < images.length; i++) {
      const res = await backupImageToGoogleDrive(images[i], `${prefix}-${Date.now()}-${i}.png`);
      if (res.ok) {
        setDriveStatusMsg(`Backed up to Google Drive (${new Date().toLocaleTimeString()})`);
      } else if (res.reason) {
        setDriveStatusMsg(`Drive backup skipped: ${res.reason}`);
      }
    }
  };

  const handleSaveWhiskGeneration = (gen: WhiskGeneration) => {
    const next = [gen, ...whiskHistory].slice(0, 60);
    setWhiskHistory(next);
    saveWhiskToDB(storageUid, next);
    autoBackupImagesToDrive([gen.image], 'triflow-whisk');
  };

  const handleDeleteWhiskGeneration = (id: string) => {
    const next = whiskHistory.filter((w) => w.id !== id);
    setWhiskHistory(next);
    saveWhiskToDB(storageUid, next);
  };

  const handleSaveFlowGeneration = async (gen: FlowGeneration) => {
    let persistentGen = gen;
    const converted = await blobUrlToDataUrl(gen.videoUrl);
    if (converted) {
      persistentGen = { ...gen, videoUrl: converted.dataUrl, mimeType: converted.mimeType };
      if (prefs.googleDriveAutoBackup && converted.base64) {
        const res = await backupBase64ToGoogleDrive(
          converted.base64,
          converted.mimeType,
          `triflow-video-${gen.id.slice(0, 6)}.webm`
        );
        if (res.ok) setDriveStatusMsg('Video backed up to Google Drive');
      }
    } else if (prefs.googleDriveAutoBackup && gen.videoUrl.startsWith('data:')) {
      const b64 = gen.videoUrl.split(',')[1] || '';
      if (b64) {
        await backupBase64ToGoogleDrive(b64, gen.mimeType || 'video/mp4', `triflow-video-${gen.id.slice(0, 6)}.mp4`);
      }
    }

    setFlowHistory((prev) => {
      const next = [persistentGen, ...prev].slice(0, 20);
      saveFlowToDB(storageUid, next);
      return next;
    });
  };

  const handleDeleteFlowGeneration = (id: string) => {
    setFlowHistory((prev) => {
      const next = prev.filter((f) => f.id !== id);
      saveFlowToDB(storageUid, next);
      return next;
    });
  };

  const handleDriveSyncAllNow = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    let count = 0;
    for (const item of galleryItems) {
      const res = await backupImageToGoogleDrive(item.image, `triflow-sync-${item.id.slice(0, 8)}.png`);
      if (res.ok) count++;
    }
    setDriveStatusMsg(
      count > 0
        ? `${count} images backed up to Google Drive!`
        : 'Connect/Reconnect Google Drive in Settings if token expired.'
    );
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
      sessionsRef.current = parsed.sessions;
      setSessions(parsed.sessions);
      await saveChatsToDB(storageUid, parsed.sessions);
    }
    if (parsed.whiskHistory) {
      setWhiskHistory(parsed.whiskHistory);
      await saveWhiskToDB(storageUid, parsed.whiskHistory);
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
        onSelectSession={handleSelectSession}
        onNewChat={handleNewChat} onDeleteSession={handleDeleteSession} onTogglePinSession={handleTogglePinSession}
        allGems={allGems} activeGemId={prefs.activeGemId} onSelectGem={(gemId) => updatePrefs({ activeGemId: gemId })}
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
            user={user} apiKey={apiKey}
            chatModel={prefs.chatModel} imageModel={prefs.imageModel}
            resolutionTier={prefs.resolutionTier} aspectRatio={prefs.aspectRatio}
            realismMode={prefs.realismMode} cameraPreset={prefs.cameraPreset}
            seedInput={prefs.seedInput} lockSeed={prefs.lockSeed}
            onChangeChatModel={(m) => updatePrefs({ chatModel: m })}
            onChangeImageModel={(m) => updatePrefs({ imageModel: m })}
            onChangeResolution={(r) => updatePrefs({ resolutionTier: r })}
            onChangeAspectRatio={(a) => updatePrefs({ aspectRatio: a })}
            onChangeRealismMode={(r) => updatePrefs({ realismMode: r })}
            onChangeCameraPreset={(c) => updatePrefs({ cameraPreset: c })}
            onChangeSeedInput={(s) => updatePrefs({ seedInput: s })}
            onChangeLockSeed={(l) => updatePrefs({ lockSeed: l })}
            session={activeSession} activeGem={activeGem}
            onUpdateMessages={handleUpdateMessages}
            onImagesCreated={(imgs) => autoBackupImagesToDrive(imgs, 'triflow-chat')}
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
            apiKey={apiKey}
            imageModel={prefs.imageModel} resolutionTier={prefs.resolutionTier}
            aspectRatio={prefs.aspectRatio} realismMode={prefs.realismMode}
            cameraPreset={prefs.cameraPreset} seedInput={prefs.seedInput} lockSeed={prefs.lockSeed}
            onChangeImageModel={(m) => updatePrefs({ imageModel: m })}
            onChangeResolution={(r) => updatePrefs({ resolutionTier: r })}
            onChangeAspectRatio={(a) => updatePrefs({ aspectRatio: a })}
            onChangeRealismMode={(r) => updatePrefs({ realismMode: r })}
            onChangeCameraPreset={(c) => updatePrefs({ cameraPreset: c })}
            onChangeSeedInput={(s) => updatePrefs({ seedInput: s })}
            onChangeLockSeed={(l) => updatePrefs({ lockSeed: l })}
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
            onSaveGeneration={handleSaveFlowGeneration}
            onDeleteGeneration={handleDeleteFlowGeneration}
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
        chatModel={prefs.chatModel} onChangeChatModel={(m) => updatePrefs({ chatModel: m })}
        imageModel={prefs.imageModel} onChangeImageModel={(m) => updatePrefs({ imageModel: m })}
        resolutionTier={prefs.resolutionTier} onChangeResolution={(r) => updatePrefs({ resolutionTier: r })}
        aspectRatio={prefs.aspectRatio} onChangeAspectRatio={(a) => updatePrefs({ aspectRatio: a })}
        realismMode={prefs.realismMode} onChangeRealismMode={(r) => updatePrefs({ realismMode: r })}
        cameraPreset={prefs.cameraPreset} onChangeCameraPreset={(c) => updatePrefs({ cameraPreset: c })}
        customGems={customGems} onAddCustomGem={handleAddCustomGem} onDeleteCustomGem={handleDeleteCustomGem}
        stats={{ chats: sessions.length, images: galleryItems.length + flowHistory.length }}
        onCloudSyncNow={handleDriveSyncAllNow} onExportBackup={handleExportBackup} onImportBackup={handleImportBackup}
        googleDriveAutoBackup={prefs.googleDriveAutoBackup}
        onToggleGoogleDriveAutoBackup={(v) => updatePrefs({ googleDriveAutoBackup: v })}
        driveStatusMsg={driveStatusMsg}
      />

      <ImageLightbox
        item={lightboxItem}
        onClose={() => setLightboxItem(null)}
        onUseSeed={(seed) => updatePrefs({ seedInput: String(seed), lockSeed: true })}
        onSendToWhisk={(img) => { setIncomingWhiskImage(img); setMode('whisk'); }}
      />
    </div>
  );
}
