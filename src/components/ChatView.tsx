import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Send, ImagePlus, Sparkles, Download, Layers, X, Wand2, Pencil, Copy, Check,
  RotateCcw, Volume2, Mic, Square, Lock, Unlock, Dices, SlidersHorizontal,
  FileText, ZoomIn, Film, LayoutGrid, ChevronDown, ChevronRight, UserCheck,
  Shirt, Globe, BookOpen,
} from 'lucide-react';
import {
  AspectRatio, ChatMessage, ChatSession, CustomGem, IdentityLockMode,
  ImageAttachment, ProCameraOptions, RealismStyle, ResolutionTier,
} from '../types';
import {
  ASPECT_RATIOS, BODY_BUILDS, CAMERA_BODIES, CAMERA_PRESETS, COLOR_GRADES,
  enhancePromptWithGemini, generateChatImage, getModelCompanies, getModelDisplayLabel,
  GUIDANCE_LEVELS, IDENTITY_LOCK_MODES, isImageModelId, LIGHTING_PRESETS,
  REALISM_MODES, RESOLUTION_TIERS, SHOT_FRAMINGS, SKIN_TONES, streamGeminiChat,
} from '../services/gemini';
import { downloadImage, fileToOptimizedAttachment } from '../utils/image';
import { FormattedMessage } from './FormattedMessage';
import { TriFlowLogo } from './TriFlowLogo';
import { LightboxItem } from './ImageLightbox';

interface ChatViewProps {
  user: User | null;
  apiKey: string;
  chatModel: string;
  imageModel: string;
  resolutionTier: ResolutionTier;
  aspectRatio: AspectRatio;
  realismMode: RealismStyle;
  cameraPreset: string;
  seedInput: string;
  lockSeed: boolean;
  onChangeChatModel: (model: string) => void;
  onChangeImageModel: (model: string) => void;
  onChangeResolution: (tier: ResolutionTier) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onChangeRealismMode: (style: RealismStyle) => void;
  onChangeCameraPreset: (cam: string) => void;
  onChangeSeedInput: (s: string) => void;
  onChangeLockSeed: (l: boolean) => void;
  session: ChatSession | null;
  activeGem: CustomGem;
  onUpdateMessages: (messages: ChatMessage[], firstPrompt?: string) => void;
  onOpenWhiskWithImage: (image: ImageAttachment) => void;
  onOpenFlowWithImage: (image: ImageAttachment) => void;
  onOpenLightbox: (item: LightboxItem) => void;
  onSwitchToWhisk: () => void;
  onSwitchToFlow: () => void;
  darkMode: boolean;
  isDesktopView?: boolean;
}

const STARTER_PROMPTS = [
  { title: 'Real Candid Photo', prompt: '২৬ বছরের একজন বাংলাদেশি যুবক, হালকা দাড়ি, সাদা সুতির পাঞ্জাবি পরা, ঢাকার চায়ের দোকানের বেঞ্চে বসে হালকা হাসছে, বিকেলের ন্যাচারাল রোদ, বাস্তব ক্যান্ডিড ছবি', imageMode: true },
  { title: 'Ultra-Real Portrait', prompt: 'Candid real-life close-up photo of a young woman smiling in warm morning daylight, natural skin pores, stray hairs, smartphone documentary feel', imageMode: true },
  { title: 'Code & Logic', prompt: 'Write a clean modern React search filter component with TypeScript.', imageMode: false },
];

const PRO_TEMPLATES = [
  { label: 'Formal Suit Portrait', prompt: 'Wearing a sharp tailored dark navy suit and white shirt, confident natural posture, soft daylight', isImg: true },
  { label: 'Street Candid Shot', prompt: 'Candid full body shot walking casually on a sunlit city street wearing casual jacket and jeans', isImg: true },
  { label: 'Bangla → English Fix', prompt: 'নিচের বাংলা লেখাটি প্রফেশনাল ও ন্যাচারাল ইংরেজিতে অনুবাদ করো: ', isImg: false },
  { label: 'Code Debugger', prompt: 'Review and fix bugs in this code cleanly: ', isImg: false },
];

export function ChatView({
  user, apiKey, chatModel, imageModel, resolutionTier, aspectRatio,
  realismMode, cameraPreset, seedInput, lockSeed,
  onChangeChatModel, onChangeImageModel, onChangeResolution, onChangeAspectRatio,
  onChangeRealismMode, onChangeCameraPreset, onChangeSeedInput, onChangeLockSeed,
  session, activeGem, onUpdateMessages, onOpenWhiskWithImage, onOpenFlowWithImage,
  onOpenLightbox, onSwitchToWhisk, onSwitchToFlow, darkMode, isDesktopView = false,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ImageAttachment[]>([]);
  const [lockedPerson, setLockedPerson] = useState<ImageAttachment | null>(null);
  const [poseDressRef, setPoseDressRef] = useState<ImageAttachment | null>(null);
  const [identityLockMode, setIdentityLockMode] = useState<IdentityLockMode>('body-and-face');

  const [cameraBody, setCameraBody] = useState('auto');
  const [lightingPreset, setLightingPreset] = useState('auto');
  const [shotFraming, setShotFraming] = useState('auto');
  const [colorGrade, setColorGrade] = useState('auto');
  const [bodyBuild, setBodyBuild] = useState('original');
  const [skinTone, setSkinTone] = useState('original');
  const [guidanceScale, setGuidanceScale] = useState<number>(5.0);
  const [negativePrompt, setNegativePrompt] = useState('');
  const [autoTranslateBangla, setAutoTranslateBangla] = useState(true);

  const [isImageGenMode, setIsImageGenMode] = useState(false);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [expandedCompany, setExpandedCompany] = useState<string | null>('cloudflare');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [variations, setVariations] = useState<1 | 2>(1);
  const [isSending, setIsSending] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'bn-BD' | 'en-US'>('bn-BD');

  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraftText, setEditDraftText] = useState('');
  const [editDraftImages, setEditDraftImages] = useState<ImageAttachment[]>([]);

  const fileRef = useRef<HTMLInputElement>(null);
  const editFileRef = useRef<HTMLInputElement>(null);
  const lockedPersonRef = useRef<HTMLInputElement>(null);
  const poseDressRefInput = useRef<HTMLInputElement>(null);
  const mainTextareaRef = useRef<HTMLTextAreaElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);
  const topMenuRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const messages = session?.messages ?? [];
  const firstName = user?.displayName?.split(' ')[0] || 'Creator';

  const currentUnifiedModel = isImageGenMode ? imageModel : chatModel;
  const currentModelLabel = getModelDisplayLabel(currentUnifiedModel);
  const companies = getModelCompanies();

  const adjustHeight = (el: HTMLTextAreaElement | null, maxPx: number) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
  };

  useEffect(() => {
    adjustHeight(mainTextareaRef.current, 220);
  }, [input]);

  useEffect(() => {
    adjustHeight(editTextareaRef.current, 260);
  }, [editDraftText, editingMsgId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  useEffect(() => {
    if (!topMenuOpen) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (topMenuRef.current && !topMenuRef.current.contains(e.target as Node)) {
        setTopMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
    };
  }, [topMenuOpen]);

  const handleSelectUnifiedModel = (modelId: string) => {
    if (modelId === 'auto') {
      onChangeChatModel('auto');
      onChangeImageModel('auto');
      setIsImageGenMode(false);
    } else if (isImageModelId(modelId)) {
      onChangeImageModel(modelId);
      setIsImageGenMode(true);
    } else {
      onChangeChatModel(modelId);
      setIsImageGenMode(false);
    }
    setTopMenuOpen(false);
  };

  const handleAttach = async (e: React.ChangeEvent<HTMLInputElement>, target: 'main' | 'edit' | 'lockPerson' | 'poseDress') => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const converted = await Promise.all(files.map((f) => fileToOptimizedAttachment(f, 504)));
    if (target === 'edit') {
      setEditDraftImages((prev) => [...prev, ...converted]);
    } else if (target === 'lockPerson') {
      setLockedPerson(converted[0]);
      if (identityLockMode === 'off') setIdentityLockMode('body-and-face');
      setIsImageGenMode(true);
    } else if (target === 'poseDress') {
      setPoseDressRef(converted[0]);
      if (identityLockMode === 'off') setIdentityLockMode('body-and-face');
      setIsImageGenMode(true);
    } else {
      setAttachments((prev) => [...prev, ...converted]);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsSending(false);
  };

  const handleEnhanceInput = async () => {
    if (!input.trim() || enhancing) return;
    setEnhancing(true);
    try {
      setInput(await enhancePromptWithGemini(apiKey, input.trim()));
    } finally {
      setEnhancing(false);
    }
  };

  const handleExportChat = () => {
    if (!messages.length) return;
    const text = messages.map((m) => `[${m.role.toUpperCase()}]:\n${m.text}\n`).join('\n---\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(session?.title || 'triflow-chat').replace(/\s+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildProCamera = (hasPoseDress: boolean): ProCameraOptions => ({
    cameraBody,
    lightingPreset,
    shotFraming,
    colorGrade,
    bodyBuild,
    skinTone,
    guidanceScale,
    negativePrompt: negativePrompt.trim() || undefined,
    identityLockMode,
    hasPoseDressRef: hasPoseDress,
    autoTranslateBangla,
  });

  const executePrompt = async (params: {
    historyPrefix: ChatMessage[];
    promptText: string;
    promptImages: ImageAttachment[];
    useImageGen: boolean;
    hasPoseDress: boolean;
  }) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: params.promptText || 'Create photo preserving locked person identity',
      images: params.promptImages.length ? params.promptImages : undefined,
      timestamp: Date.now(),
    };
    const modelMsgId = crypto.randomUUID();
    const initialModelMsg: ChatMessage = {
      id: modelMsgId,
      role: 'model',
      text: params.useImageGen ? `Creating ${variations}x ${resolutionTier} real-life photo...` : 'Thinking...',
      timestamp: Date.now(),
      modelUsed: params.useImageGen ? imageModel : chatModel,
    };

    const baseMessages = [...params.historyPrefix, userMsg];
    onUpdateMessages([...baseMessages, initialModelMsg], userMsg.text);
    setIsSending(true);

    const proCamera = buildProCamera(params.hasPoseDress);

    try {
      const baseSeed = seedInput.trim() !== '' && !Number.isNaN(Number(seedInput)) ? Number(seedInput) : undefined;
      if (params.useImageGen) {
        const results = await Promise.all(
          Array.from({ length: variations }).map((_, idx) =>
            generateChatImage({
              apiKey, model: imageModel, prompt: userMsg.text, attachments: params.promptImages,
              aspectRatio, resolutionTier, realismMode, cameraPreset, proCamera,
              seed: baseSeed !== undefined ? baseSeed + idx : undefined,
              strictLock: params.promptImages.length > 0 && identityLockMode !== 'off',
              signal: controller.signal,
            })
          )
        );
        const allImages = results.flatMap((r) => r.images);
        const primarySeed = results[0]?.seed;
        if (primarySeed !== undefined && !lockSeed) onChangeSeedInput(String(primarySeed));
        onUpdateMessages([
          ...baseMessages,
          {
            ...initialModelMsg,
            text: results[0]?.text || 'Generated image:',
            images: allImages,
            seedUsed: primarySeed,
            modelUsed: results[0]?.modelUsed || imageModel,
            resolutionTier,
            aspectRatio,
          },
        ]);
      } else {
        const result = await streamGeminiChat({
          apiKey, model: chatModel, history: params.historyPrefix, prompt: userMsg.text,
          attachments: params.promptImages, systemInstruction: activeGem.systemInstruction,
          imageModel, aspectRatio, resolutionTier, realismMode, cameraPreset, proCamera, seed: baseSeed,
          signal: controller.signal,
          onChunk: (partial) => onUpdateMessages([...baseMessages, { ...initialModelMsg, text: partial }]),
        });
        if (result.seed !== undefined && !lockSeed) onChangeSeedInput(String(result.seed));
        onUpdateMessages([
          ...baseMessages,
          {
            ...initialModelMsg,
            text: result.text,
            images: result.images,
            seedUsed: result.seed,
            modelUsed: result.modelUsed || chatModel,
            resolutionTier: result.images?.length ? resolutionTier : undefined,
            aspectRatio: result.images?.length ? aspectRatio : undefined,
          },
        ]);
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        onUpdateMessages([...baseMessages, { ...initialModelMsg, text: 'Generation stopped.' }]);
      } else {
        onUpdateMessages([...baseMessages, { ...initialModelMsg, text: err instanceof Error ? err.message : 'Something went wrong.', isError: true }]);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsSending(false);
      }
    }
  };

  const handleSend = async (overridePrompt?: string, overrideImageMode?: boolean) => {
    const text = (overridePrompt ?? input).trim();
    const lockActive = identityLockMode !== 'off';
    const combinedImages: ImageAttachment[] = [];
    if (lockActive && lockedPerson) combinedImages.push(lockedPerson);
    if (lockActive && poseDressRef) combinedImages.push(poseDressRef);
    combinedImages.push(...attachments);

    const hasPoseDress = Boolean(lockActive && lockedPerson && poseDressRef);
    const useImageGen = overrideImageMode ?? (isImageGenMode || Boolean(lockActive && lockedPerson));

    if ((!text && combinedImages.length === 0) || isSending) return;

    if (!overridePrompt) setInput('');
    setAttachments([]);
    setToolsOpen(false);
    setTemplatesOpen(false);

    await executePrompt({
      historyPrefix: messages,
      promptText: text,
      promptImages: combinedImages,
      useImageGen,
      hasPoseDress,
    });
  };

  const startEditingMessage = (msg: ChatMessage) => {
    if (isSending) handleStop();
    setEditingMsgId(msg.id);
    setEditDraftText(msg.text);
    setEditDraftImages(msg.images ? [...msg.images] : []);
  };

  const submitEditedMessage = async (msgIndex: number) => {
    if (!editDraftText.trim() && editDraftImages.length === 0) return;
    const historyPrefix = messages.slice(0, msgIndex);
    const nextText = editDraftText.trim();
    const nextImgs = [...editDraftImages];
    const nextMsg = messages[msgIndex + 1];
    const wasImg = Boolean(nextMsg?.images?.length) || isImageGenMode;
    setEditingMsgId(null);
    await executePrompt({
      historyPrefix,
      promptText: nextText,
      promptImages: nextImgs,
      useImageGen: wasImg,
      hasPoseDress: Boolean(identityLockMode !== 'off' && lockedPerson && poseDressRef),
    });
  };

  const handleRegenerateResponse = async (modelMsgIndex: number) => {
    const prevUserIndex = modelMsgIndex - 1;
    const prevUser = messages[prevUserIndex];
    if (!prevUser || prevUser.role !== 'user') return;
    const wasImage = Boolean(messages[modelMsgIndex]?.images?.length) || isImageGenMode;
    await executePrompt({
      historyPrefix: messages.slice(0, prevUserIndex),
      promptText: prevUser.text,
      promptImages: prevUser.images ?? [],
      useImageGen: wasImage,
      hasPoseDress: Boolean(identityLockMode !== 'off' && lockedPerson && poseDressRef),
    });
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleSpeak = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  };

  const handleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void };
      webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = voiceLang;
    setListening(true);
    rec.onresult = (e) => {
      const t = e.results[0]?.[0]?.transcript || '';
      setInput((prev) => (prev ? `${prev} ${t}` : t));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start();
  };

  const lockActive = identityLockMode !== 'off';

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* SINGLE HIDDEN TOP MENU ICON (TIERED COMPANY MODELS + WHISK + FLOW + TEMPLATES) */}
      <div className="px-4 sm:px-6 pt-2 pb-1 flex items-center justify-between gap-2 relative" ref={topMenuRef}>
        <button
          onClick={() => setTopMenuOpen((o) => !o)}
          className={`px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-2 transition ${
            darkMode
              ? 'bg-[#181A20] border-[#333537] hover:border-[#38BDF8]/50 text-zinc-200'
              : 'bg-zinc-100 border-zinc-200 hover:border-blue-400 text-zinc-800'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span className="truncate max-w-[190px]">{currentModelLabel}</span>
          <ChevronDown className={`w-3.5 h-3.5 opacity-70 transition-transform ${topMenuOpen ? 'rotate-180' : ''}`} />
        </button>

        {activeGem.id !== 'default' && (
          <span className="px-2.5 py-1 rounded-full text-[11px] bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30">
            {activeGem.name}
          </span>
        )}

        {topMenuOpen && (
          <div
            className={`absolute left-4 sm:left-6 top-11 z-40 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border p-3 shadow-2xl space-y-2.5 max-h-[75vh] overflow-y-auto ${
              darkMode ? 'triflow-glass border-[#333537] text-zinc-200' : 'bg-white border-zinc-200 text-zinc-900'
            }`}
          >
            {/* AUTO SMART ROUTER */}
            <button
              onClick={() => handleSelectUnifiedModel('auto')}
              className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition ${
                currentUnifiedModel === 'auto'
                  ? 'bg-[#38BDF8]/20 border-[#38BDF8]/60 text-[#38BDF8]'
                  : 'bg-[#0E0F12]/80 border-[#333537] hover:border-[#38BDF8]/40'
              }`}
            >
              <span>✨ Auto (Smart All-in-One Router)</span>
              <span className="text-[10px] opacity-80">Zero-Stop</span>
            </button>

            {/* TIERED COMPANY LIST (LOWEST LIMIT AT TOP -> UNLIMITED AT BOTTOM) */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-1">
                Companies &amp; Models (Limit &amp; Cost)
              </div>

              {companies.map((company) => {
                const isOpen = expandedCompany === company.companyId;
                const hasSelected = company.models.some((m) => m.id === currentUnifiedModel);
                return (
                  <div
                    key={company.companyId}
                    className={`rounded-xl border overflow-hidden ${
                      hasSelected ? 'border-[#38BDF8]/60' : 'border-[#333537]'
                    } ${darkMode ? 'bg-[#0E0F12]/90' : 'bg-zinc-50'}`}
                  >
                    <button
                      onClick={() => setExpandedCompany(isOpen ? null : company.companyId)}
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-white/5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold flex items-center gap-1.5">
                          <span>{company.companyName}</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-zinc-300 font-normal">
                            {company.kind}
                          </span>
                        </div>
                        <div className="text-[10px] text-amber-300/90 truncate">{company.limitBadge}</div>
                      </div>
                      <ChevronRight className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                    </button>

                    {isOpen && (
                      <div className="border-t border-white/10 p-1.5 space-y-1">
                        {company.models.map((m) => {
                          const active = currentUnifiedModel === m.id;
                          return (
                            <button
                              key={m.id}
                              onClick={() => handleSelectUnifiedModel(m.id)}
                              className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-2 transition ${
                                active
                                  ? 'bg-[#38BDF8]/20 text-[#38BDF8] font-semibold'
                                  : 'hover:bg-white/10 text-zinc-300'
                              }`}
                            >
                              <span className="truncate">{m.label}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/40 text-emerald-300 shrink-0">
                                {m.costLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* QUICK STUDIO SWITCHERS & EXPORT */}
            <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-2">
              <button
                onClick={() => { setTopMenuOpen(false); onSwitchToWhisk(); }}
                className="px-3 py-2 rounded-xl text-xs font-medium bg-purple-500/15 text-purple-300 border border-purple-500/30 hover:bg-purple-500/25 flex items-center justify-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5" /> Whisk Studio
              </button>
              <button
                onClick={() => { setTopMenuOpen(false); onSwitchToFlow(); }}
                className="px-3 py-2 rounded-xl text-xs font-medium bg-teal-500/15 text-teal-300 border border-teal-500/30 hover:bg-teal-500/25 flex items-center justify-center gap-1.5"
              >
                <Film className="w-3.5 h-3.5" /> Flow Studio
              </button>
            </div>

            {messages.length > 0 && (
              <button
                onClick={() => { setTopMenuOpen(false); handleExportChat(); }}
                className="w-full px-3 py-2 rounded-xl text-xs border border-[#333537] text-zinc-300 hover:bg-white/5 flex items-center justify-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" /> Export Conversation
              </button>
            )}
          </div>
        )}
      </div>

      {/* CHAT FEED */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        <div className="max-w-3xl mx-auto">
          {messages.length === 0 ? (
            <div className="pt-5 pb-8 space-y-7">
              <div>
                <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight"><span className="gemini-gradient-text">Hello, {firstName}</span></h1>
                <p className="text-base sm:text-lg text-zinc-400 mt-2">
                  All-in-One AI Studio — 7 Providers, Pro Camera &amp; 100% Person Lock.
                </p>
              </div>
              <div className={`grid gap-3 ${isDesktopView ? 'grid-cols-4' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'}`}>
                {STARTER_PROMPTS.map((item) => (
                  <button key={item.title} onClick={() => handleSend(item.prompt, item.imageMode)} className={`text-left p-4 rounded-2xl border transition flex flex-col justify-between gap-4 ${darkMode ? 'bg-[#181A20] border-[#333537] hover:bg-[#22252E]' : 'bg-zinc-50 border-zinc-200 hover:bg-zinc-100'}`}>
                    <span className="text-xs font-medium leading-relaxed">{item.prompt}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#38BDF8]">
                      {item.imageMode ? <><Wand2 className="w-3.5 h-3.5" /> Create Real Photo</> : <><Sparkles className="w-3.5 h-3.5" /> Try prompt</>}
                    </span>
                  </button>
                ))}
                <button onClick={onSwitchToFlow} className={`text-left p-4 rounded-2xl border transition flex flex-col justify-between gap-4 ${darkMode ? 'bg-[#181A20] border-teal-500/30 hover:bg-teal-500/10' : 'bg-teal-50 border-teal-200 hover:bg-teal-100'}`}>
                  <span className="text-xs font-medium leading-relaxed">Direct AI cinema &amp; animate your images in Flow Video Studio.</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-teal-400 font-semibold"><Film className="w-3.5 h-3.5" /> Launch Flow</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <input ref={editFileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => handleAttach(e, 'edit')} />
              {messages.map((msg, idx) => {
                const isEditing = editingMsgId === msg.id;
                return (
                  <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'model' && (
                      <div className="w-8 h-8 rounded-full bg-[#181A20] border border-[#333537] flex items-center justify-center shrink-0 mt-1"><TriFlowLogo className="w-6 h-6" /></div>
                    )}
                    <div className={`${isEditing ? 'w-full' : 'max-w-[88%]'} space-y-2 ${msg.role === 'user' && !isEditing ? 'items-end flex flex-col' : ''}`}>
                      {isEditing ? (
                        <div className={`w-full rounded-3xl border p-4 space-y-3 shadow-lg ${darkMode ? 'bg-[#181A20] border-[#38BDF8]' : 'bg-zinc-100 border-blue-500'}`}>
                          {editDraftImages.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {editDraftImages.map((img, i) => (
                                <div key={i} className="relative">
                                  <img src={img.previewUrl} alt="Edit attachment" className="w-16 h-16 rounded-xl object-cover border border-white/15" />
                                  <button onClick={() => setEditDraftImages((p) => p.filter((_, index) => index !== i))} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-black text-white flex items-center justify-center"><X className="w-3 h-3" /></button>
                                </div>
                              ))}
                            </div>
                          )}
                          <textarea
                            ref={editTextareaRef}
                            rows={2}
                            autoFocus
                            value={editDraftText}
                            onChange={(e) => setEditDraftText(e.target.value)}
                            className="w-full bg-transparent text-sm leading-relaxed outline-none resize-none overflow-y-auto max-h-[260px]"
                          />
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                            <button onClick={() => editFileRef.current?.click()} className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs flex items-center gap-1"><ImagePlus className="w-3.5 h-3.5" /> Image</button>
                            <div className="flex items-center gap-2">
                              <button onClick={() => setEditingMsgId(null)} className="px-3.5 py-1.5 rounded-full text-xs text-zinc-400 hover:text-white">Cancel</button>
                              <button onClick={() => submitEditedMessage(idx)} className="px-4 py-1.5 rounded-full bg-[#38BDF8] text-zinc-950 text-xs font-semibold">Update</button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className={`rounded-3xl px-4 py-3 text-sm leading-relaxed space-y-3 ${msg.role === 'user' ? (darkMode ? 'bg-[#22252E] text-white' : 'bg-blue-600 text-white') : msg.isError ? 'bg-red-500/10 border border-red-500/30 text-red-300' : ''}`}>
                            {msg.images && msg.images.length > 0 && (
                              <div className={`grid gap-2 ${msg.images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                {msg.images.map((img, i) => (
                                  <div key={i} className="rounded-2xl overflow-hidden border border-white/10 bg-black/30 max-w-md relative group">
                                    <button
                                      onClick={() => onOpenLightbox({ image: img, title: msg.text, seed: msg.seedUsed, tier: msg.resolutionTier || resolutionTier })}
                                      className="block w-full relative"
                                    >
                                      <img src={img.previewUrl} alt="Generated" className="w-full max-h-96 object-contain" />
                                      <span className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white opacity-80 group-hover:opacity-100"><ZoomIn className="w-3.5 h-3.5" /></span>
                                    </button>
                                    {msg.role === 'model' && (
                                      <div className="p-2 flex flex-wrap items-center gap-1.5 bg-black/45">
                                        <button onClick={() => downloadImage(img, `triflow-${msg.resolutionTier || resolutionTier}-${i}.png`, msg.resolutionTier || resolutionTier)} className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] flex items-center gap-1 text-white">
                                          <Download className="w-3 h-3" /> Save
                                        </button>
                                        <button
                                          onClick={() => {
                                            setLockedPerson(img);
                                            if (identityLockMode === 'off') setIdentityLockMode('body-and-face');
                                            setIsImageGenMode(true);
                                            setToolsOpen(true);
                                          }}
                                          className="px-2.5 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/35 text-[11px] flex items-center gap-1 text-amber-200"
                                        >
                                          <Lock className="w-3 h-3" /> Lock Face
                                        </button>
                                        <button onClick={() => onOpenWhiskWithImage(img)} className="px-2.5 py-1 rounded-full bg-purple-500/20 hover:bg-purple-500/35 text-[11px] flex items-center gap-1 text-purple-200">
                                          <Layers className="w-3 h-3" /> Whisk
                                        </button>
                                        <button onClick={() => onOpenFlowWithImage(img)} className="px-2.5 py-1 rounded-full bg-teal-500/20 hover:bg-teal-500/35 text-[11px] flex items-center gap-1 text-teal-200">
                                          <Film className="w-3 h-3" /> Flow
                                        </button>
                                        {msg.seedUsed !== undefined && (
                                          <button onClick={() => { onChangeSeedInput(String(msg.seedUsed)); onChangeLockSeed(true); setToolsOpen(true); }} className="px-2 py-1 rounded-full bg-blue-500/20 text-[10px] text-blue-200 flex items-center gap-1">
                                            <Lock className="w-2.5 h-2.5" /> {msg.seedUsed}
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {msg.text && (
                              msg.role === 'model' && !msg.isError ? <FormattedMessage text={msg.text} /> : <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 px-1 text-zinc-500">
                            {msg.role === 'user' ? (
                              <>
                                <button onClick={() => startEditingMessage(msg)} className="p-1.5 rounded-full hover:bg-white/10 hover:text-white transition text-xs flex items-center gap-1"><Pencil className="w-3.5 h-3.5" /> Edit</button>
                                <button onClick={() => handleCopy(msg.id, msg.text)} className="p-1.5 rounded-full hover:bg-white/10 hover:text-white transition">{copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}</button>
                              </>
                            ) : (
                              <>
                                <button onClick={() => handleCopy(msg.id, msg.text)} className="p-1.5 rounded-full hover:bg-white/10 hover:text-white transition">{copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}</button>
                                <button onClick={() => handleRegenerateResponse(idx)} disabled={isSending} className="p-1.5 rounded-full hover:bg-white/10 hover:text-white transition disabled:opacity-40"><RotateCcw className="w-3.5 h-3.5" /></button>
                                <button onClick={() => handleSpeak(msg.text)} className="p-1.5 rounded-full hover:bg-white/10 hover:text-white transition"><Volume2 className="w-3.5 h-3.5" /></button>
                                {msg.modelUsed && <span className="text-[10px] text-zinc-500 truncate max-w-[180px]">{msg.modelUsed}</span>}
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </div>

      {/* CLEAN GEMINI COMPOSER WITH HIDDEN PRO TOOLS & PROMPT LIBRARY */}
      <div className="px-4 sm:px-6 safe-bottom pt-2">
        <div className="max-w-3xl mx-auto">
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => handleAttach(e, 'main')} />
          <input ref={lockedPersonRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handleAttach(e, 'lockPerson')} />
          <input ref={poseDressRefInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handleAttach(e, 'poseDress')} />

          <div className={`rounded-3xl border p-3 transition ${darkMode ? 'bg-[#181A20] border-[#333537] focus-within:border-[#38BDF8]/60' : 'bg-zinc-100 border-zinc-300 focus-within:border-blue-500'}`}>
            {((lockActive && (lockedPerson || poseDressRef)) || attachments.length > 0) && (
              <div className="flex flex-wrap items-center gap-2 mb-2 px-1">
                {lockActive && lockedPerson && (
                  <div className="relative flex items-center gap-1.5 px-2 py-1 rounded-2xl bg-amber-500/15 border border-amber-500/40">
                    <img onClick={() => onOpenLightbox({ image: lockedPerson, title: 'Locked Main Person' })} src={lockedPerson.previewUrl} alt="Locked" className="w-9 h-9 rounded-xl object-cover cursor-pointer" />
                    <span className="text-[10px] text-amber-200 font-semibold flex items-center gap-1"><Lock className="w-3 h-3" /> Person</span>
                    <button onClick={() => setLockedPerson(null)} className="w-4 h-4 rounded-full bg-black text-white flex items-center justify-center"><X className="w-2.5 h-2.5" /></button>
                  </div>
                )}
                {lockActive && poseDressRef && (
                  <div className="relative flex items-center gap-1.5 px-2 py-1 rounded-2xl bg-purple-500/15 border border-purple-500/40">
                    <img onClick={() => onOpenLightbox({ image: poseDressRef, title: 'Target Dress / Pose Ref' })} src={poseDressRef.previewUrl} alt="Pose/Dress" className="w-9 h-9 rounded-xl object-cover cursor-pointer" />
                    <span className="text-[10px] text-purple-200 font-semibold flex items-center gap-1"><Shirt className="w-3 h-3" /> Dress/Pose</span>
                    <button onClick={() => setPoseDressRef(null)} className="w-4 h-4 rounded-full bg-black text-white flex items-center justify-center"><X className="w-2.5 h-2.5" /></button>
                  </div>
                )}
                {attachments.map((att, idx) => (
                  <div key={idx} className="relative">
                    <img onClick={() => onOpenLightbox({ image: att, title: 'Attachment' })} src={att.previewUrl} alt="Upload" className="w-11 h-11 rounded-xl object-cover border border-white/15 cursor-pointer" />
                    <button onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black text-white flex items-center justify-center"><X className="w-2.5 h-2.5" /></button>
                  </div>
                ))}
              </div>
            )}

            {/* HIDDEN PROMPT TEMPLATES DRAWER */}
            {templatesOpen && (
              <div className="pb-2.5 mb-2 border-b border-white/10 flex flex-wrap gap-1.5">
                {PRO_TEMPLATES.map((t) => (
                  <button
                    key={t.label}
                    onClick={() => {
                      setInput((prev) => (prev ? `${prev} ${t.prompt}` : t.prompt));
                      if (t.isImg) setIsImageGenMode(true);
                      setTemplatesOpen(false);
                    }}
                    className="px-2.5 py-1 rounded-full text-[11px] bg-[#0E0F12] border border-[#333537] hover:border-[#38BDF8] text-zinc-200"
                  >
                    + {t.label}
                  </button>
                ))}
              </div>
            )}

            {/* HIDDEN DRAWER: 100% PERSON LOCK + BODY/SKIN + FULL PRO CAMERA + AUTO TRANSLATE */}
            {toolsOpen && (
              <div className="pb-3 mb-2.5 border-b border-white/10 space-y-2.5 max-h-[48vh] overflow-y-auto pr-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => setIsImageGenMode((v) => !v)}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium flex items-center gap-1.5 border ${isImageGenMode ? 'bg-[#38BDF8]/20 text-[#38BDF8] border-[#38BDF8]/50' : 'bg-[#0E0F12] border-[#333537] text-zinc-300'}`}
                  >
                    <Wand2 className="w-3 h-3" /> {isImageGenMode ? 'Photo Mode: ON' : 'Photo Mode'}
                  </button>
                  <button
                    onClick={() => setAutoTranslateBangla((v) => !v)}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium flex items-center gap-1 border ${autoTranslateBangla ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : 'bg-[#0E0F12] border-[#333537] text-zinc-400'}`}
                  >
                    <Globe className="w-3 h-3" /> BN→EN: {autoTranslateBangla ? 'ON' : 'OFF'}
                  </button>
                  <button
                    onClick={handleEnhanceInput}
                    disabled={enhancing || !input.trim()}
                    className="px-3 py-1 rounded-full text-[11px] bg-[#0E0F12] border border-purple-500/35 text-purple-300 flex items-center gap-1 disabled:opacity-40"
                  >
                    <Sparkles className={`w-3 h-3 ${enhancing ? 'animate-spin' : ''}`} /> Enhance
                  </button>
                  <button
                    onClick={() => setVoiceLang((l) => (l === 'bn-BD' ? 'en-US' : 'bn-BD'))}
                    className="px-2.5 py-1 rounded-full text-[11px] bg-[#0E0F12] border border-[#333537] text-zinc-300"
                  >
                    Mic: {voiceLang === 'bn-BD' ? 'BN' : 'EN'}
                  </button>
                  <button
                    onClick={() => setVariations((v) => (v === 1 ? 2 : 1))}
                    className="px-2.5 py-1 rounded-full text-[11px] bg-[#0E0F12] border border-[#333537] text-emerald-300"
                  >
                    {variations}x Pic
                  </button>
                </div>

                <div className="rounded-2xl bg-[#0E0F12] border border-amber-500/30 p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-amber-300 flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Person Lock &amp; Body/Skin
                    </span>
                    <select
                      value={identityLockMode}
                      onChange={(e) => setIdentityLockMode(e.target.value as IdentityLockMode)}
                      className="px-2 py-1 rounded-lg text-[10px] bg-[#181A20] border border-[#333537] text-amber-200 outline-none max-w-[230px]"
                    >
                      {IDENTITY_LOCK_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </select>
                  </div>

                  {lockActive && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => lockedPersonRef.current?.click()}
                          className="px-2.5 py-2 rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 hover:bg-amber-500/10 text-[11px] text-amber-200 flex items-center justify-center gap-1.5"
                        >
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{lockedPerson ? 'Change Main Person' : '1. Main Person (Lock)'}</span>
                        </button>
                        <button
                          onClick={() => poseDressRefInput.current?.click()}
                          className="px-2.5 py-2 rounded-xl border border-dashed border-purple-500/40 bg-purple-500/5 hover:bg-purple-500/10 text-[11px] text-purple-200 flex items-center justify-center gap-1.5"
                        >
                          <Shirt className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{poseDressRef ? 'Change Dress/Pose Ref' : '2. Dress/Pose Ref (Opt)'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={bodyBuild}
                          onChange={(e) => {
                            const val = e.target.value;
                            setBodyBuild(val);
                            if (val !== 'original') setIdentityLockMode('face-custom-body');
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#181A20] border border-[#333537] text-zinc-200 outline-none"
                        >
                          {BODY_BUILDS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
                        </select>
                        <select
                          value={skinTone}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSkinTone(val);
                            if (val !== 'original' && identityLockMode === 'body-and-face') {
                              setIdentityLockMode('face-custom-body');
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#181A20] border border-[#333537] text-zinc-200 outline-none"
                        >
                          {SKIN_TONES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      </div>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  <select value={shotFraming} onChange={(e) => setShotFraming(e.target.value)} className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#0E0F12] border border-emerald-500/40 text-emerald-200 font-medium outline-none">
                    {SHOT_FRAMINGS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                  <select value={realismMode} onChange={(e) => onChangeRealismMode(e.target.value as RealismStyle)} className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#0E0F12] border border-blue-500/40 text-blue-200 outline-none">
                    {REALISM_MODES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                  <select value={cameraBody} onChange={(e) => setCameraBody(e.target.value)} className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#0E0F12] border border-[#333537] outline-none">
                    {CAMERA_BODIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                  <select value={cameraPreset} onChange={(e) => onChangeCameraPreset(e.target.value)} className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#0E0F12] border border-[#333537] outline-none">
                    {CAMERA_PRESETS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                  <select value={lightingPreset} onChange={(e) => setLightingPreset(e.target.value)} className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#0E0F12] border border-[#333537] outline-none">
                    {LIGHTING_PRESETS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                  <select value={colorGrade} onChange={(e) => setColorGrade(e.target.value)} className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#0E0F12] border border-[#333537] outline-none">
                    {COLOR_GRADES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                  </select>
                  <select value={resolutionTier} onChange={(e) => onChangeResolution(e.target.value as ResolutionTier)} className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#0E0F12] border border-purple-500/40 text-purple-200 font-semibold outline-none">
                    {RESOLUTION_TIERS.map((t) => <option key={t} value={t}>Quality: {t}</option>)}
                  </select>
                  <select value={aspectRatio} onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)} className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#0E0F12] border border-[#333537] outline-none">
                    {ASPECT_RATIOS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                  <select value={guidanceScale} onChange={(e) => setGuidanceScale(Number(e.target.value))} className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#0E0F12] border border-[#333537] outline-none">
                    {GUIDANCE_LEVELS.map((g) => <option key={g.value} value={g.value}>Prompt: {g.label}</option>)}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center gap-1 bg-[#0E0F12] border border-[#333537] rounded-xl px-2.5 py-1">
                    <span className="text-[10px] text-zinc-400">Seed</span>
                    <input type="number" value={seedInput} onChange={(e) => onChangeSeedInput(e.target.value)} placeholder="Auto" className="w-16 bg-transparent text-[11px] outline-none" />
                    <button onClick={() => onChangeSeedInput(String(Math.floor(Math.random() * 99999999)))} className="text-zinc-400 hover:text-white"><Dices className="w-3 h-3" /></button>
                    <button onClick={() => onChangeLockSeed(!lockSeed)} className={lockSeed ? 'text-[#38BDF8]' : 'text-zinc-500'}>{lockSeed ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}</button>
                  </div>
                  <input
                    type="text"
                    value={negativePrompt}
                    onChange={(e) => setNegativePrompt(e.target.value)}
                    placeholder="Negative (avoid: blur, plastic skin, extra fingers...)"
                    className="flex-1 min-w-[180px] px-3 py-1 rounded-xl text-[11px] bg-[#0E0F12] border border-[#333537] outline-none placeholder:text-zinc-600"
                  />
                </div>
              </div>
            )}

            {/* GEMINI-STYLE AUTO-GROWING TEXTAREA BOARD */}
            <textarea
              ref={mainTextareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
              placeholder={
                lockActive && lockedPerson
                  ? 'Describe new outfit, accessories, pose, body language or scene...'
                  : isImageGenMode
                  ? 'Describe the real photo you want...'
                  : 'Ask TriFlow AI...'
              }
              className="w-full bg-transparent px-2 py-1.5 text-sm leading-relaxed outline-none resize-none overflow-y-auto placeholder:text-zinc-500 max-h-[220px]"
            />

            {/* MINIMAL CLEAN ACTION BAR */}
            <div className="flex items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-1">
                <button onClick={() => fileRef.current?.click()} className="p-2 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white" title="Attach image">
                  <ImagePlus className="w-4 h-4" />
                </button>
                <button onClick={handleVoiceInput} className={`p-2 rounded-full transition ${listening ? 'bg-red-500/20 text-red-400 animate-pulse' : 'hover:bg-white/10 text-zinc-400 hover:text-white'}`} title="Voice input">
                  <Mic className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setTemplatesOpen((t) => !t)}
                  className={`p-2 rounded-full transition ${templatesOpen ? 'bg-purple-500/20 text-purple-300' : 'hover:bg-white/10 text-zinc-400 hover:text-white'}`}
                  title="Quick Prompt Templates"
                >
                  <BookOpen className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setToolsOpen((s) => !s)}
                  className={`p-2 rounded-full transition relative ${toolsOpen || isImageGenMode || (lockActive && lockedPerson) ? 'bg-[#38BDF8]/20 text-[#38BDF8]' : 'hover:bg-white/10 text-zinc-400 hover:text-white'}`}
                  title="Pro Camera, Person Lock & AI Tools"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  {(isImageGenMode || (lockActive && lockedPerson)) && <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400" />}
                </button>
                {(isImageGenMode || (lockActive && lockedPerson)) && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#38BDF8]/15 text-[#38BDF8] font-medium">
                    {lockActive && lockedPerson ? (poseDressRef ? 'Locked + Pose/Dress' : 'Person Locked') : 'Photo Mode'}
                  </span>
                )}
              </div>

              {isSending ? (
                <button onClick={handleStop} title="Stop" className="p-2.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/40"><Square className="w-4 h-4 fill-current" /></button>
              ) : (
                <button onClick={() => handleSend()} disabled={!input.trim() && !(lockActive && lockedPerson) && attachments.length === 0} className="p-2.5 rounded-full bg-[#38BDF8] text-zinc-950 hover:opacity-90 disabled:opacity-35"><Send className="w-4 h-4" /></button>
              )}
            </div>
          </div>

          <p className="text-[11px] text-center text-zinc-500 mt-2">
            TriFlow AI Studio • Created by <span className="font-semibold text-[#38BDF8]">NAHIM</span>
          </p>
        </div>
      </div>
    </div>
  );
}
