import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Send, ImagePlus, Sparkles, Download, Layers, X, Wand2, Pencil, Copy, Check,
  RotateCcw, Volume2, Mic, Square, Lock, Unlock, Dices, SlidersHorizontal,
  FileText, ZoomIn, Film, LayoutGrid, ChevronDown, UserCheck, Shirt,
} from 'lucide-react';
import {
  AspectRatio, ChatMessage, ChatSession, CustomGem, IdentityLockMode,
  ImageAttachment, ProCameraOptions, RealismStyle, ResolutionTier,
} from '../types';
import {
  ASPECT_RATIOS, CAMERA_BODIES, CAMERA_PRESETS, COLOR_GRADES,
  enhancePromptWithGemini, generateChatImage, GUIDANCE_LEVELS,
  IDENTITY_LOCK_MODES, isImageModelId, LIGHTING_PRESETS, REALISM_MODES,
  RESOLUTION_TIERS, SHOT_FRAMINGS, streamGeminiChat, UNIFIED_MODELS,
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
  const [identityLockMode, setIdentityLockMode] = useState<IdentityLockMode>('face-only');

  const [cameraBody, setCameraBody] = useState('auto');
  const [lightingPreset, setLightingPreset] = useState('auto');
  const [shotFraming, setShotFraming] = useState('auto');
  const [colorGrade, setColorGrade] = useState('auto');
  const [guidanceScale, setGuidanceScale] = useState<number>(5.0);
  const [negativePrompt, setNegativePrompt] = useState('');

  const [isImageGenMode, setIsImageGenMode] = useState(false);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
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
  const currentModelObj = UNIFIED_MODELS.find((m) => m.id === currentUnifiedModel) || UNIFIED_MODELS[0];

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
  };

  const handleAttach = async (e: React.ChangeEvent<HTMLInputElement>, target: 'main' | 'edit' | 'lockPerson' | 'poseDress') => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    // Max 512px guarantees 100% compatibility with Cloudflare FLUX.2 Dev & Klein multi-reference
    const converted = await Promise.all(files.map((f) => fileToOptimizedAttachment(f, 512)));
    if (target === 'edit') {
      setEditDraftImages((prev) => [...prev, ...converted]);
    } else if (target === 'lockPerson') {
      setLockedPerson(converted[0]);
      setIsImageGenMode(true);
    } else if (target === 'poseDress') {
      setPoseDressRef(converted[0]);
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
    guidanceScale,
    negativePrompt: negativePrompt.trim() || undefined,
    identityLockMode,
    hasPoseDressRef: hasPoseDress,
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
      text: params.useImageGen ? `Creating ${variations}x ${resolutionTier} pro photograph...` : 'Thinking...',
      timestamp: Date.now(),
      modelUsed: params.useImageGen ? imageMo
