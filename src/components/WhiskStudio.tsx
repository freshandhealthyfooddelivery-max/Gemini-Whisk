import React, { useEffect, useRef, useState } from 'react';
import {
  Plus, Upload, Type, Dices, X, Sparkles, Download, Wand2, RefreshCw,
  User as UserIcon, Mountain, Palette, Loader2, Lock, Unlock, Trash2,
  ZoomIn, Film, SlidersHorizontal, Globe,
} from 'lucide-react';
import {
  AspectRatio, IdentityLockMode, ImageAttachment, ProCameraOptions,
  RealismStyle, ResolutionTier, WhiskCardItem, WhiskCategory, WhiskGeneration,
} from '../types';
import {
  ASPECT_RATIOS, BODY_BUILDS, CAMERA_BODIES, CAMERA_PRESETS, COLOR_GRADES,
  describeReferenceImage, enhancePromptWithGemini, generateWhiskComposition,
  GUIDANCE_LEVELS, IDENTITY_LOCK_MODES, IMAGE_MODELS, LIGHTING_PRESETS,
  REALISM_MODES, RESOLUTION_TIERS, SHOT_FRAMINGS, SKIN_TONES,
} from '../services/gemini';
import { loadUserPrefs, saveUserPrefs } from '../lib/storage';
import { downloadImage, fileToOptimizedAttachment } from '../utils/image';
import { LightboxItem } from './ImageLightbox';

interface WhiskStudioProps {
  apiKey: string;
  imageModel: string;
  resolutionTier: ResolutionTier;
  aspectRatio: AspectRatio;
  realismMode: RealismStyle;
  cameraPreset: string;
  seedInput: string;
  lockSeed: boolean;
  onChangeImageModel: (model: string) => void;
  onChangeResolution: (tier: ResolutionTier) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onChangeRealismMode: (style: RealismStyle) => void;
  onChangeCameraPreset: (cam: string) => void;
  onChangeSeedInput: (s: string) => void;
  onChangeLockSeed: (l: boolean) => void;
  history: WhiskGeneration[];
  onSaveGeneration: (gen: WhiskGeneration) => void;
  onDeleteGeneration: (id: string) => void;
  incomingImage: ImageAttachment | null;
  onClearIncomingImage: () => void;
  onSendToFlow?: (image: ImageAttachment) => void;
  onOpenLightbox: (item: LightboxItem) => void;
  darkMode: boolean;
  isDesktopView?: boolean;
}

const PRESETS: Record<WhiskCategory, string[]> = {
  subject: [
    'A candid real-life portrait of a 26-year-old Bangladeshi man wearing a white cotton panjabi with natural smile',
    'A realistic close-up portrait of a young woman in warm daylight, natural skin texture and hair',
    'A sleek iridescent mechanical hummingbird perched on a dewy lotus',
    'A realistic Bengal tiger walking through glowing misty bamboo',
  ],
  scene: [
    'A bustling Dhaka street tea stall in soft late afternoon sunlight, realistic wet pavement',
    'A rain-slicked Kyoto lantern alley at twilight with natural wet reflections',
    'A sunlit botanical glasshouse overlooking misty mountain clouds',
    'A cozy Parisian bakery corner during golden hour autumn',
  ],
  style: [
    'Raw unedited real-life candid smartphone photograph, natural skin pores and authentic ambient light',
    '35mm documentary street photography, true colors and natural shadows',
    'ARRI Alexa 65 cinema still, atmospheric depth, rich natural film tone',
    'Studio Ghibli inspired hand-painted watercolor & gouache illustration',
  ],
};

const QUICK_STYLES = ['Real Candid', 'DSLR Photo', 'Cinema 35mm', '3D Render', 'Studio Ghibli', 'Oil Art'];

const CATEGORY_META: Record<WhiskCategory, { title: string; subtitle: string; badgeColor: string; ringColor: string; icon: React.FC<{ className?: string }> }> = {
  subject: { title: 'Subject', subtitle: 'Who or what?', badgeColor: 'text-sky-300 bg-sky-500/15 border-sky-500/30', ringColor: 'hover:border-sky-400/60', icon: UserIcon },
  scene: { title: 'Scene', subtitle: 'Where?', badgeColor: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30', ringColor: 'hover:border-emerald-400/60', icon: Mountain },
  style: { title: 'Style', subtitle: 'Aesthetic?', badgeColor: 'text-purple-300 bg-purple-500/15 border-purple-500/30', ringColor: 'hover:border-purple-400/60', icon: Palette },
};

export function WhiskStudio({
  apiKey, imageModel, resolutionTier, aspectRatio, realismMode, cameraPreset, seedInput, lockSeed,
  onChangeImageModel, onChangeResolution, onChangeAspectRatio, onChangeRealismMode, onChangeCameraPreset,
  onChangeSeedInput, onChangeLockSeed, history, onSaveGeneration, onDeleteGeneration,
  incomingImage, onClearIncomingImage, onSendToFlow, onOpenLightbox, darkMode, isDesktopView = false,
}: WhiskStudioProps) {
  const initialPrefs = useRef(loadUserPrefs()).current;

  const [cards, setCards] = useState<WhiskCardItem[]>([]);
  const [activeAddingCategory, setActiveAddingCategory] = useState<WhiskCategory | null>(null);
  const [draftText, setDraftText] = useState('');
  const [extraPrompt, setExtraPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState(initialPrefs.negativePrompt);
  const [variations, setVariations] = useState<1 | 2 | 4>(1);
  const [strictLockAll, setStrictLockAll] = useState(initialPrefs.strictLockAll);
  const [identityLockMode, setIdentityLockMode] = useState<IdentityLockMode>(
    initialPrefs.identityLockMode === 'off' ? 'body-and-face' : initialPrefs.identityLockMode
  );
  const [autoTranslateBangla, setAutoTranslateBangla] = useState(initialPrefs.autoTranslateBangla);
  const [proOpen, setProOpen] = useState(false);

  const [cameraBody, setCameraBody] = useState(initialPrefs.cameraBody);
  const [lightingPreset, setLightingPreset] = useState(initialPrefs.lightingPreset);
  const [shotFraming, setShotFraming] = useState(initialPrefs.shotFraming);
  const [colorGrade, setColorGrade] = useState(initialPrefs.colorGrade);
  const [bodyBuild, setBodyBuild] = useState(initialPrefs.bodyBuild);
  const [skinTone, setSkinTone] = useState(initialPrefs.skinTone);
  const [guidanceScale, setGuidanceScale] = useState<number>(initialPrefs.guidanceScale);

  const [enhancing, setEnhancing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [describingId, setDescribingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedGen, setSelectedGen] = useState<WhiskGeneration | null>(history[0] ?? null);
  const [batchResults, setBatchResults] = useState<WhiskGeneration[]>([]);
  const [refineText, setRefineText] = useState('');
  const [refining, setRefining] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetCategory = useRef<WhiskCategory>('subject');

  useEffect(() => {
    if (!selectedGen && history.length > 0) {
      setSelectedGen(history[0]);
    }
  }, [history, selectedGen]);

  useEffect(() => {
    saveUserPrefs({
      strictLockAll,
      identityLockMode,
      autoTranslateBangla,
      cameraBody,
      lightingPreset,
      shotFraming,
      colorGrade,
      bodyBuild,
      skinTone,
      guidanceScale,
      negativePrompt,
    });
  }, [
    strictLockAll,
    identityLockMode,
    autoTranslateBangla,
    cameraBody,
    lightingPreset,
    shotFraming,
    colorGrade,
    bodyBuild,
    skinTone,
    guidanceScale,
    negativePrompt,
  ]);

  const subjects = cards.filter((c) => c.category === 'subject');
  const scenes = cards.filter((c) => c.category === 'scene');
  const styles = cards.filter((c) => c.category === 'style');

  const triggerUploadFor = (category: WhiskCategory) => {
    uploadTargetCategory.current = category;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const attachment = await fileToOptimizedAttachment(file, 504);
      setCards((prev) => [...prev, { id: crypto.randomUUID(), category: uploadTargetCategory.current, text: '', image: attachment, locked: true }]);
      setActiveAddingCategory(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const handleAddTextCard = (category: WhiskCategory) => {
    if (!draftText.trim()) return;
    setCards((prev) => [...prev, { id: crypto.randomUUID(), category, text: draftText.trim(), locked: false }]);
    setDraftText('');
    setActiveAddingCategory(null);
  };

  const handleRandomPreset = (category: WhiskCategory) => {
    const pool = PRESETS[category];
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setCards((prev) => [...prev.filter((c) => c.category !== category), { id: crypto.randomUUID(), category, text: pick }]);
    setActiveAddingCategory(null);
  };

  const handleAutoCaption = async (card: WhiskCardItem) => {
    if (!card.image) return;
    setDescribingId(card.id);
    setError(null);
    try {
      const caption = await describeReferenceImage({ apiKey, image: card.image, category: card.category });
      setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, text: caption } : c)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Auto-caption failed.');
    } finally {
      setDescribingId(null);
    }
  };

  const handleEnhanceExtra = async () => {
    if (!extraPrompt.trim() || enhancing) return;
    setEnhancing(true);
    try { setExtraPrompt(await enhancePromptWithGemini(apiKey, extraPrompt)); }
    finally { setEnhancing(false); }
  };

  const handlePinImageToCategory = (image: ImageAttachment, category: WhiskCategory, label = '') => {
    setCards((prev) => [...prev, { id: crypto.randomUUID(), category, text: label, image, locked: true }]);
  };

  const proCamera: ProCameraOptions = {
    cameraBody,
    lightingPreset,
    shotFraming,
    colorGrade,
    bodyBuild,
    skinTone,
    guidanceScale,
    negativePrompt: negativePrompt.trim() || undefined,
    identityLockMode: strictLockAll ? identityLockMode : 'off',
    autoTranslateBangla,
  };

  const handleGenerateWhisk = async () => {
    if (cards.length === 0 && !extraPrompt.trim()) {
      setError('Add at least one Subject, Scene, Style, or prompt to generate.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const activeSeed =
        lockSeed && seedInput.trim() !== '' && !Number.isNaN(Number(seedInput))
          ? Number(seedInput)
          : undefined;

      const results = await Promise.all(
        Array.from({ length: variations }).map((_, idx) =>
          generateWhiskComposition({
            apiKey, model: imageModel, subjects, scenes, styles, extraPrompt, negativePrompt,
            aspectRatio, resolutionTier, realismMode, cameraPreset, proCamera,
            seed: activeSeed !== undefined ? activeSeed + idx : undefined,
            strictLockAll: strictLockAll && identityLockMode !== 'off',
          })
        )
      );

      const newGens: WhiskGeneration[] = results.map((r) => ({
        id: crypto.randomUUID(),
        image: r.images[0],
        caption: r.text,
        promptSummary: r.promptSummary,
        aspectRatio,
        resolutionTier,
        model: r.modelUsed || imageModel,
        seed: r.seed,
        createdAt: Date.now(),
      }));

      setBatchResults(newGens);
      setSelectedGen(newGens[0]);
      newGens.slice().reverse().forEach((g) => onSaveGeneration(g));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Whisk generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGen || !refineText.trim()) return;
    setError(null);
    setRefining(true);
    try {
      const result = await generateWhiskComposition({
        apiKey, model: imageModel, subjects, scenes, styles, extraPrompt: '',
        aspectRatio: selectedGen.aspectRatio, resolutionTier: selectedGen.resolutionTier || resolutionTier,
        realismMode, cameraPreset, proCamera,
        seed: lockSeed && selectedGen.seed ? selectedGen.seed : undefined,
        refineSourceImage: selectedGen.image, refineInstruction: refineText.trim(),
      });
      const gen: WhiskGeneration = {
        id: crypto.randomUUID(),
        image: result.images[0],
        caption: result.text,
        promptSummary: `Refined: ${refineText.trim()}`,
        aspectRatio: selectedGen.aspectRatio,
        resolutionTier: selectedGen.resolutionTier || resolutionTier,
        model: result.modelUsed || imageModel,
        seed: result.seed,
        createdAt: Date.now(),
      };
      setBatchResults([gen]);
      setSelectedGen(gen);
      onSaveGeneration(gen);
      setRefineText('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Refinement failed.');
    } finally {
      setRefining(false);
    }
  };

  const renderBucket = (category: WhiskCategory) => {
    const meta = CATEGORY_META[category];
    const Icon = meta.icon;
    const items = cards.filter((c) => c.category === category);
    const isAdding = activeAddingCategory === category;

    return (
      <div key={category} className={`rounded-3xl border p-4 flex flex-col gap-3 transition ${darkMode ? 'triflow-card border-white/10' : 'bg-white border-zinc-200 shadow-sm'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border flex items-center gap-1.5 ${meta.badgeColor}`}><Icon className="w-3.5 h-3.5" /> {meta.title}</span>
            <span className="text-xs text-zinc-500 hidden sm:inline">{meta.subtitle}</span>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => handleRandomPreset(category)} className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10"><Dices className="w-4 h-4" /></button>
            <button onClick={() => { setDraftText(''); setActiveAddingCategory(isAdding ? null : category); }} className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white"><Plus className="w-4 h-4" /></button>
          </div>
        </div>

        {items.map((item) => (
          <div key={item.id} className={`relative rounded-2xl border p-3 space-y-2 ${darkMode ? 'bg-[#07090F]/85 border-white/10' : 'bg-zinc-50 border-zinc-200'}`}>
            <div className="flex items-center justify-between gap-2">
              {item.image ? (
                <button onClick={() => setCards((prev) => prev.map((c) => (c.id === item.id ? { ...c, locked: !c.locked } : c)))} className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 border ${item.locked ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-white/5 text-zinc-400 border-white/10'}`}>
                  {item.locked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />} {item.locked ? 'Locked' : 'Unlocked'}
                </button>
              ) : <span className="text-[10px] text-zinc-500">Text prompt</span>}
              <button onClick={() => setCards((prev) => prev.filter((c) => c.id !== item.id))} className="w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-500"><X className="w-3.5 h-3.5" /></button>
            </div>
            {item.image && (
              <div className="relative rounded-xl overflow-hidden bg-black/30">
                <img onClick={() => onOpenLightbox({ image: item.image!, title: meta.title })} src={item.image.previewUrl} alt={meta.title} className="w-full h-36 object-cover cursor-pointer" />
                <button onClick={() => handleAutoCaption(item)} disabled={describingId === item.id} className="absolute bottom-2 left-2 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur text-[11px] text-white flex items-center gap-1">
                  {describingId === item.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-[#38BDF8]" />} Auto-caption
                </button>
              </div>
            )}
            <input type="text" value={item.text} onChange={(e) => setCards((prev) => prev.map((c) => (c.id === item.id ? { ...c, text: e.target.value } : c)))} placeholder={`Describe this ${category}...`} className="w-full bg-transparent text-xs outline-none placeholder:text-zinc-500" />
          </div>
        ))}

        {isAdding ? (
          <div className={`rounded-2xl border p-3 space-y-2.5 ${darkMode ? 'bg-[#07090F]/90 border-[#38BDF8]/50' : 'bg-blue-50/50 border-blue-300'}`}>
            <textarea rows={2} autoFocus value={draftText} onChange={(e) => setDraftText(e.target.value)} placeholder={`Describe ${meta.title.toLowerCase()}...`} className="w-full bg-transparent text-xs outline-none resize-none placeholder:text-zinc-500" />
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => handleAddTextCard(category)} disabled={!draftText.trim()} className="px-3 py-1.5 rounded-full bg-[#38BDF8] text-zinc-950 text-xs font-semibold disabled:opacity-40">Add Text</button>
              <button onClick={() => triggerUploadFor(category)} className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs flex items-center gap-1.5"><Upload className="w-3.5 h-3.5" /> Upload Image</button>
              <button onClick={() => setActiveAddingCategory(null)} className="ml-auto text-xs text-zinc-400">Cancel</button>
            </div>
          </div>
        ) : (
          <div className={`rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center gap-3 text-center transition ${darkMode ? `border-white/10 bg-[#07090F]/50 ${meta.ringColor}` : `border-zinc-300 bg-zinc-50 ${meta.ringColor}`}`}>
            <button onClick={() => { setDraftText(''); setActiveAddingCategory(category); }} className={`w-11 h-11 rounded-full flex items-center justify-center transition hover:scale-105 ${darkMode ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-white hover:bg-zinc-100 text-zinc-900 shadow'}`}><Plus className="w-5 h-5" /></button>
            <div className="flex items-center gap-2 text-xs">
              <button onClick={() => triggerUploadFor(category)} className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 flex items-center gap-1"><Upload className="w-3 h-3" /> Image</button>
              <button onClick={() => { setDraftText(''); setActiveAddingCategory(category); }} className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 flex items-center gap-1"><Type className="w-3 h-3" /> Text</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5 max-w-6xl w-full mx-auto space-y-5 safe-bottom">
      <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleFileChange} />

      {incomingImage && (
        <div className="rounded-2xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 p-3 flex flex-wrap items-center gap-3">
          <img src={incomingImage.previewUrl} alt="Incoming" className="w-12 h-12 rounded-xl object-cover" />
          <div className="text-xs flex-1 min-w-[180px]"><div className="font-semibold">Image imported</div><div className="text-zinc-400">Pin it to a Whisk slot:</div></div>
          <div className="flex items-center gap-1.5">
            {(['subject', 'scene', 'style'] as WhiskCategory[]).map((cat) => (
              <button key={cat} onClick={() => { handlePinImageToCategory(incomingImage, cat); onClearIncomingImage(); }} className="px-3 py-1.5 rounded-full bg-[#181A20] text-xs font-medium capitalize border border-white/10">+ {cat}</button>
            ))}
            <button onClick={onClearIncomingImage} className="p-1.5 text-zinc-400"><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300 text-xs font-medium mb-2">
            <Sparkles className="w-3.5 h-3.5" /> Whisk Remix Studio • TriFlow AI
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold">Remix <span className="gemini-gradient-text">Subject, Scene &amp; Style</span></h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              const next = !strictLockAll;
              setStrictLockAll(next);
              if (!next) setIdentityLockMode('off');
              else if (identityLockMode === 'off') setIdentityLockMode('body-and-face');
            }}
            className={`px-3.5 py-2 rounded-full border text-xs font-medium flex items-center gap-1.5 transition ${strictLockAll && identityLockMode !== 'off' ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' : 'border-white/10 text-zinc-400'}`}
          >
            {strictLockAll && identityLockMode !== 'off' ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            {strictLockAll && identityLockMode !== 'off' ? 'Person Lock: ON' : 'Person Lock: OFF'}
          </button>
          <button onClick={() => { handleRandomPreset('subject'); handleRandomPreset('scene'); handleRandomPreset('style'); }} className="px-4 py-2 rounded-full border border-white/10 hover:bg-white/5 text-xs font-medium flex items-center gap-2">
            <Dices className="w-4 h-4 text-[#38BDF8]" /> Surprise Me
          </button>
        </div>
      </div>

      <div className={`grid gap-4 ${isDesktopView ? 'grid-cols-3' : 'grid-cols-1 md:grid-cols-3'}`}>
        {renderBucket('subject')}
        {renderBucket('scene')}
        {renderBucket('style')}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-zinc-500 mr-1">Quick Style:</span>
        {QUICK_STYLES.map((st) => (
          <button key={st} onClick={() => setCards((prev) => [...prev.filter((c) => c.category !== 'style'), { id: crypto.randomUUID(), category: 'style', text: st }])} className={`px-2.5 py-1 rounded-full text-[11px] border transition ${darkMode ? 'triflow-card border-white/10 text-zinc-300' : 'bg-zinc-100 border-zinc-200 text-zinc-700'}`}>+ {st}</button>
        ))}
      </div>

      <div className={`rounded-3xl border p-4 space-y-3 ${darkMode ? 'triflow-glass border-white/15' : 'bg-white border-zinc-200 shadow-sm'}`}>
        <div className="flex items-center gap-2">
          <input type="text" value={extraPrompt} onChange={(e) => setExtraPrompt(e.target.value)} placeholder="Extra details (new dress, accessories, pose, body language, scene)..." className="flex-1 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-zinc-500" />
          <button onClick={handleEnhanceExtra} disabled={enhancing || !extraPrompt.trim()} className="px-3 py-1.5 rounded-full bg-purple-500/15 text-purple-300 text-xs flex items-center gap-1 disabled:opacity-40">
            <Sparkles className={`w-3.5 h-3.5 ${enhancing ? 'animate-spin' : ''}`} /> Enhance
          </button>
        </div>

        {proOpen && (
          <div className="pt-2.5 border-t border-white/10 space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select value={imageModel} onChange={(e) => onChangeImageModel(e.target.value)} className={`px-3 py-1.5 rounded-xl text-xs border outline-none ${darkMode ? 'bg-[#07090F] border-[#38BDF8]/40 text-[#38BDF8]' : 'bg-zinc-100 border-zinc-300'}`}>
                {IMAGE_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
              <select value={identityLockMode} onChange={(e) => setIdentityLockMode(e.target.value as IdentityLockMode)} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-amber-500/40 text-amber-200 outline-none">
                {IDENTITY_LOCK_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
              <select
                value={bodyBuild}
                onChange={(e) => {
                  setBodyBuild(e.target.value);
                  if (e.target.value !== 'original') setIdentityLockMode('face-custom-body');
                }}
                className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-white/10 outline-none"
              >
                {BODY_BUILDS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
              <select
                value={skinTone}
                onChange={(e) => {
                  setSkinTone(e.target.value);
                  if (e.target.value !== 'original' && identityLockMode === 'body-and-face') {
                    setIdentityLockMode('face-custom-body');
                  }
                }}
                className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-white/10 outline-none"
              >
                {SKIN_TONES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              <select value={shotFraming} onChange={(e) => setShotFraming(e.target.value)} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-emerald-500/40 text-emerald-200 outline-none">
                {SHOT_FRAMINGS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
              <select value={realismMode} onChange={(e) => onChangeRealismMode(e.target.value as RealismStyle)} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-blue-500/40 text-blue-200 outline-none">
                {REALISM_MODES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
              <select value={cameraBody} onChange={(e) => setCameraBody(e.target.value)} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-white/10 outline-none">
                {CAMERA_BODIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              <select value={cameraPreset} onChange={(e) => onChangeCameraPreset(e.target.value)} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-white/10 outline-none">
                {CAMERA_PRESETS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              <select value={lightingPreset} onChange={(e) => setLightingPreset(e.target.value)} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-white/10 outline-none">
                {LIGHTING_PRESETS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
              <select value={colorGrade} onChange={(e) => setColorGrade(e.target.value)} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-white/10 outline-none">
                {COLOR_GRADES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
              </select>
              <select value={resolutionTier} onChange={(e) => onChangeResolution(e.target.value as ResolutionTier)} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-purple-500/40 text-purple-200 font-semibold outline-none">
                {RESOLUTION_TIERS.map((t) => <option key={t} value={t}>Quality: {t}</option>)}
              </select>
              <select value={aspectRatio} onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-white/10 outline-none">
                {ASPECT_RATIOS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
              <select value={guidanceScale} onChange={(e) => setGuidanceScale(Number(e.target.value))} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-white/10 outline-none">
                {GUIDANCE_LEVELS.map((g) => <option key={g.value} value={g.value}>Prompt: {g.label}</option>)}
              </select>
              <select value={variations} onChange={(e) => setVariations(Number(e.target.value) as 1 | 2 | 4)} className="px-3 py-1.5 rounded-xl text-xs bg-[#07090F] border border-emerald-500/40 text-emerald-300 font-semibold outline-none">
                <option value={1}>1 Image</option>
                <option value={2}>2 Variations</option>
                <option value={4}>4 Variations</option>
              </select>
              <button
                type="button"
                onClick={() => setAutoTranslateBangla((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 ${autoTranslateBangla ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : 'bg-[#07090F] border-white/10 text-zinc-400'}`}
              >
                <Globe className="w-3.5 h-3.5" /> BN→EN: {autoTranslateBangla ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs ${darkMode ? 'bg-[#07090F] border-white/10' : 'bg-zinc-100 border-zinc-300'}`}>
                <span className="text-zinc-500 text-[11px]">Seed</span>
                <input type="number" value={seedInput} onChange={(e) => onChangeSeedInput(e.target.value)} placeholder="Auto" className="w-20 bg-transparent text-xs outline-none" />
                <button onClick={() => onChangeSeedInput(String(Math.floor(Math.random() * 99999999)))} className="text-zinc-400 hover:text-white"><Dices className="w-3.5 h-3.5" /></button>
                <button onClick={() => onChangeLockSeed(!lockSeed)} className={lockSeed ? 'text-[#38BDF8]' : 'text-zinc-500'}>{lockSeed ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}</button>
              </div>
              <input type="text" value={negativePrompt} onChange={(e) => setNegativePrompt(e.target.value)} placeholder="Negative (avoid: blur, plastic skin, watermark, extra fingers)..." className={`flex-1 min-w-[200px] px-3.5 py-1.5 rounded-xl text-xs border outline-none ${darkMode ? 'bg-[#07090F] border-white/10 placeholder:text-zinc-600' : 'bg-zinc-50 border-zinc-200'}`} />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            onClick={() => setProOpen((o) => !o)}
            className={`px-3.5 py-2 rounded-full text-xs font-medium border flex items-center gap-1.5 transition ${proOpen ? 'bg-[#38BDF8]/20 text-[#38BDF8] border-[#38BDF8]/50' : 'border-white/10 text-zinc-300 hover:bg-white/5'}`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> {proOpen ? 'Hide Pro Camera' : 'Pro Camera & Lock'}
          </button>

          <button onClick={handleGenerateWhisk} disabled={loading} className="px-6 py-2.5 rounded-full gemini-sparkle-bg text-white text-sm font-semibold flex items-center gap-2 hover:opacity-95 transition disabled:opacity-50 shadow-lg">
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating...</> : <><Wand2 className="w-4 h-4" /> Whisk It</>}
          </button>
        </div>
      </div>

      {error && <div className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-300">{error}</div>}

      {(selectedGen || loading) && (
        <div className={`rounded-3xl border p-5 space-y-4 ${darkMode ? 'triflow-card border-white/15' : 'bg-white border-zinc-200 shadow-sm'}`}>
          {loading ? (
            <div className="h-80 rounded-2xl bg-[#07090F] flex flex-col items-center justify-center gap-3 animate-pulse">
              <Sparkles className="w-8 h-8 text-[#38BDF8] animate-spin" />
              <p className="text-sm text-zinc-400">Creating {variations}x {resolutionTier} photorealistic Whisk art...</p>
            </div>
          ) : (
            selectedGen && (
              <div className="space-y-4">
                {batchResults.length > 1 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {batchResults.map((b) => (
                      <button key={b.id} onClick={() => setSelectedGen(b)} className={`rounded-xl overflow-hidden border aspect-square ${selectedGen.id === b.id ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/40' : 'border-white/10'}`}>
                        <img src={b.image.previewUrl} alt="Variation" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}

                <div className={`grid gap-6 items-start ${isDesktopView ? 'grid-cols-12' : 'grid-cols-1 lg:grid-cols-12'}`}>
                  <div className={`${isDesktopView ? 'col-span-7' : 'lg:col-span-7'} rounded-2xl overflow-hidden bg-black/40 border border-white/10 relative group`}>
                    <button onClick={() => onOpenLightbox({ image: selectedGen.image, title: selectedGen.promptSummary, seed: selectedGen.seed, tier: selectedGen.resolutionTier || resolutionTier })} className="block w-full relative">
                      <img src={selectedGen.image.previewUrl} alt={selectedGen.promptSummary} className="w-full max-h-[520px] object-contain mx-auto" />
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/70 text-[11px] text-white flex items-center gap-1"><ZoomIn className="w-3.5 h-3.5" /> Tap to Zoom</span>
                    </button>
                  </div>
                  <div className={`${isDesktopView ? 'col-span-5' : 'lg:col-span-5'} space-y-4`}>
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                        <span className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">{selectedGen.model} • {selectedGen.resolutionTier || resolutionTier}</span>
                        {selectedGen.seed !== undefined && (
                          <button onClick={() => { onChangeSeedInput(String(selectedGen.seed)); onChangeLockSeed(true); }} className="px-2.5 py-0.5 rounded-full bg-blue-500/15 text-[#38BDF8] text-[11px] flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Seed: {selectedGen.seed}
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-zinc-200 leading-relaxed">{selectedGen.promptSummary}</p>
                      {selectedGen.caption && <p className="text-xs text-zinc-400 mt-2">{selectedGen.caption}</p>}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => downloadImage(selectedGen.image, `triflow-whisk-${selectedGen.resolutionTier || resolutionTier}-${selectedGen.id.slice(0, 6)}.png`, selectedGen.resolutionTier || resolutionTier)} className="px-3.5 py-2 rounded-full bg-white text-zinc-900 text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-200">
                        <Download className="w-3.5 h-3.5" /> Save {selectedGen.resolutionTier || resolutionTier}
                      </button>
                      {onSendToFlow && (
                        <button onClick={() => onSendToFlow(selectedGen.image)} className="px-3.5 py-2 rounded-full bg-teal-500/20 text-teal-200 border border-teal-500/40 text-xs font-semibold flex items-center gap-1.5 hover:bg-teal-500/30">
                          <Film className="w-3.5 h-3.5" /> Send to Flow
                        </button>
                      )}
                      {(['subject', 'scene', 'style'] as WhiskCategory[]).map((cat) => (
                        <button key={cat} onClick={() => handlePinImageToCategory(selectedGen.image, cat, '')} className="px-3 py-2 rounded-full border border-white/10 hover:bg-white/10 text-xs capitalize flex items-center gap-1"><Plus className="w-3 h-3" /> {cat}</button>
                      ))}
                    </div>

                    <form onSubmit={handleRefine} className="pt-2 border-t border-white/10 space-y-2">
                      <label className="block text-xs font-medium text-zinc-400">Edit / Refine (keeps reference locked)</label>
                      <div className="flex gap-2">
                        <input type="text" value={refineText} onChange={(e) => setRefineText(e.target.value)} placeholder="e.g., 'Change sky to sunset'" className={`flex-1 px-3.5 py-2 rounded-full text-xs border outline-none ${darkMode ? 'bg-[#07090F] border-white/10' : 'bg-zinc-50 border-zinc-300'}`} />
                        <button type="submit" disabled={refining || !refineText.trim()} className="px-4 py-2 rounded-full bg-[#38BDF8] text-zinc-950 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40">
                          {refining ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Edit
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="space-y-3 pb-6">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Saved Whisk Creations ({history.length})</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {history.map((item) => (
              <div key={item.id} className={`group relative rounded-2xl overflow-hidden border aspect-square transition ${selectedGen?.id === item.id ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/30' : 'border-white/10'}`}>
                <button onClick={() => { setSelectedGen(item); onOpenLightbox({ image: item.image, title: item.promptSummary, seed: item.seed, tier: item.resolutionTier || resolutionTier }); }} className="w-full h-full block">
                  <img src={item.image.previewUrl} alt={item.promptSummary} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                </button>
                <button onClick={() => onDeleteGeneration(item.id)} className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-red-500"><Trash2 className="w-3 h-3" /></button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
