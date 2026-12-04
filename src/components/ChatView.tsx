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
  {
    tag: 'Real Candid',
    color: 'text-sky-300 bg-sky-500/15 border-sky-500/30',
    prompt: '২৬ বছরের একজন বাংলাদেশি যুবক, হালকা দাড়ি, সাদা সুতির পাঞ্জাবি পরা, ঢাকার চায়ের দোকানের বেঞ্চে বসে হালকা হাসছে, বিকেলের ন্যাচারাল রোদ, বাস্তব ক্যান্ডিড ছবি',
    imageMode: true,
  },
  {
    tag: 'Studio Portrait',
    color: 'text-purple-300 bg-purple-500/15 border-purple-500/30',
    prompt: 'Candid real-life close-up photo of a young woman smiling in warm morning daylight, natural skin pores, stray hairs, smartphone documentary feel',
    imageMode: true,
  },
  {
    tag: 'Pro Code',
    color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
    prompt: 'Write a clean modern React search filter component with TypeScript.',
    imageMode: false,
  },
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
    setIsSe
