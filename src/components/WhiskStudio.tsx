import React, { useRef, useState } from 'react';
import {
  Plus, Upload, Type, Dices, X, Sparkles, Download, Wand2, RefreshCw,
  User as UserIcon, Mountain, Palette, Loader2, Lock, Unlock, Trash2,
} from 'lucide-react';
import { AspectRatio, ImageAttachment, ResolutionTier, WhiskCardItem, WhiskCategory, WhiskGeneration } from '../types';
import {
  ASPECT_RATIOS, describeReferenceImage, enhancePromptWithGemini,
  generateWhiskComposition, IMAGE_MODELS, RESOLUTION_TIERS,
} from '../services/gemini';
import { downloadImage, fileToOptimizedAttachment } from '../utils/image';

interface WhiskStudioProps {
  apiKey: string;
  imageModel: string;
  resolutionTier: ResolutionTier;
  aspectRatio: AspectRatio;
  onChangeImageModel: (model: string) => void;
  onChangeResolution: (tier: ResolutionTier) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  history: WhiskGeneration[];
  onSaveGeneration: (gen: WhiskGeneration) => void;
  onDeleteGeneration: (id: string) => void;
  incomingImage: ImageAttachment | null;
  onClearIncomingImage: () => void;
  darkMode: boolean;
  isDesktopView?: boolean;
}

const PRESETS: Record<WhiskCategory, string[]> = {
  subject: [
    'A cute miniature red panda wearing a vintage brass astronaut helmet',
    'A sleek iridescent mechanical hummingbird made of stained glass',
    'A smiling calico cat chef holding a tiny wooden whisk',
    'A cyberpunk samurai fox carrying a glowing neon katana',
  ],
  scene: [
    'A rain-slicked Kyoto lantern alley at twilight with glowing reflections',
    'A floating botanical greenhouse orbiting above pastel clouds',
    'A cozy sunlit Parisian bakery window in autumn',
    'An ancient bioluminescent crystal cavern under a starry skylight',
  ],
  style: [
    'Tactile claymation stop-motion aesthetic, soft studio key lighting',
    'Studio Ghibli inspired hand-painted watercolor & gouache illustration',
    '3D isometric vinyl toy render with glossy subsurface scattering',
    'Retro 1980s airbrushed sci-fi paperback cover art',
  ],
};

const QUICK_STYLES = ['Photorealistic 8K', 'Studio Ghibli Anime', '3D Pixar Render', 'Cyberpunk Neon', 'Watercolor Painting', 'Cinematic Film'];

const CATEGORY_META: Record<WhiskCategory, { title: string; subtitle: string; badgeColor: string; ringColor: string; icon: React.FC<{ className?: string }> }> = {
  subject: { title: 'Subject', subtitle: 'Who or what?', badgeColor: 'text-blue-400 bg-blue-500/15 border-blue-500/30', ringColor: 'hover:border-blue-400/60', icon: UserIcon },
  scene: { title: 'Scene', subtitle: 'Where?', badgeColor: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30', ringColor: 'hover:border-emerald-400/60', icon: Mountain },
  style: { title: 'Style', subtitle: 'Aesthetic?', badgeColor: 'text-purple-400 bg-purple-500/15 border-purple-500/30', ringColor: 'hover:border-purple-400/60', icon: Palette },
};

export function WhiskStudio({
  apiKey, imageModel, resolutionTier, aspectRatio, onChangeImageModel,
  onChangeResolution, onChangeAspectRatio, history, onSaveGeneration, onDeleteGeneration,
  incomingImage, onClearIncomingImage, darkMode, isDesktopView = false,
}: WhiskStudioProps) {
  const [cards, setCards] = useState<WhiskCardItem[]>([]);
  const [activeAddingCategory, setActiveAddingCategory] = useState<WhiskCategory | null>(null);
  const [draftText, setDraftText] = useState('');
  const [extraPrompt, setExtraPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [seedInput, setSeedInput] = useState('');
  const [lockSeed, setLockSeed] = useState(false);
  const [strictLockAll, setStrictLockAll] = useState(true);
  const [enhancing, setEnhancing] = useState(false);

  const [loading, setLoading] = useState(false);
  const [describingId, setDescribingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedGen, setSelectedGen] = useState<WhiskGeneration | null>(history[0] ?? null);
  const [refineText, setRefineText] = useState('');
  const [refining, setRefining] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetCategory = useRef<WhiskCategory>('subject');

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
      const attachment = await fileToOptimizedAttachment(file, 480);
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
    try {
      setExtraPrompt(await enhancePromptWithGemini(apiKey, extraPrompt));
    } finally {
      setEnhancing(false);
    }
  };

  const handlePinImageToCategory = (image: ImageAttachment, category: WhiskCategory, label = '') => {
    setCards((prev) => [...prev, { id: crypto.randomUUID(), category, text: label, image, locked: true }]);
  };

  const handleGenerateWhisk = async () => {
    if (cards.length === 0 && !extraPrompt.trim()) {
      setError('Add at least one Subject, Scene, Style, or prompt to generate.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const numericSeed = seedInput.trim() !== '' && !Number.isNaN(Number(seedInput)) ? Number(seedInput) : undefined;
      const result = await generateWhiskComposition({
        apiKey, model: imageModel, subjects, scenes, styles, extraPrompt, negativePrompt,
        aspectRatio, resolutionTier, seed: numericSeed, strictLockAll,
      });
      if (result.seed !== undefined && !lockSeed) setSeedInput(String(result.seed));
      const gen: WhiskGeneration = {
        id: crypto.randomUUID(), image: result.images[0], caption: result.text,
        promptSummary: result.promptSummary, aspectRatio, resolutionTier, model: imageModel, seed: result.seed, createdAt: Date.now(),
      };
      setSelectedGen(gen);
      onSaveGeneration(gen);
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
        seed: lockSeed && selectedGen.seed ? selectedGen.seed : undefined,
        refineSourceImage: selectedGen.image, refineInstruction: refineText.trim(),
      });
      const gen: WhiskGeneration = {
        id: crypto.randomUUID(), image: result.images[0], caption: result.text,
        promptSummary: `Refined: ${refineText.trim()}`, aspectRatio: selectedGen.aspectRatio,
        resolutionTier: selectedGen.resolutionTier || resolutionTier, model: imageModel, seed: result.seed, createdAt: Date.now(),
      };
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
      <div key={category} className={`rounded-3xl border p-4 flex flex-col gap-3 transition ${darkMode ? 'bg-[#1E1F20] border-[#333537]' : 'bg-white border-zinc-200 shadow-sm'}`}>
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
          <div key={item.id} className={`relative rounded-2xl border p-3 space-y-2 ${darkMode ? 'bg-[#131314] border-[#333537]' : 'bg-zinc-50 border-zinc-200'}`}>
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
                <img src={item.image.previewUrl} alt={meta.title} className="w-full h-36 object-cover" />
                <button onClick={() => handleAutoCaption(item)} disabled={describingId === item.id} className="absolute bottom-2 left-2 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur text-[11px] text-white flex items-center gap-1">
                  {describingId === item.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-[#8AB4F8]" />} Auto-caption
                </button>
              </div>
            )}
            <input type="text" value={item.text} onChange={(e) => setCards((prev) => prev.map((c) => (c.id === item.id ? { ...c, text: e.target.value } : c)))} placeholder={`Describe this ${category}...`} className="w-full bg-transparent text-xs outline-none placeholder:text-zinc-500" />
          </div>
        ))}

        {isAdding ? (
          <div className={`rounded-2xl border p-3 space-y-2.5 ${darkMode ? 'bg-[#131314] border-[#8AB4F8]/50' : 'bg-blue-50/50 border-blue-300'}`}>
            <textarea rows={2} autoFocus value={draftText} onChange={(e) => setDraftText(e.target.value)} placeholder={`Describe ${meta.title.toLowerCase()}...`} className="w-full bg-transparent text-xs outline-none resize-none placeholder:text-zinc-500" />
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => handleAddTextCard(category)} disabled={!draftText.trim()} className="px-3 py-1.5 rounded-full bg-[#8AB4F8] text-zinc-950 text-xs font-semibold disabled:opacity-40">Add Text</button>
              <button onClick={() => triggerUploadFor(category)} className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs flex items-center gap-1.5"><Upload className="w-3.5 h-3.5" /> Upload Image</button>
              <button onClick={() => setActiveAddingCategory(null)} className="ml-auto text-xs text-zinc-400">Cancel</button>
            </div>
          </div>
        ) : (
          <div className={`rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center gap-3 text-center transition ${darkMode ? `border-[#333537] bg-[#131314]/60 ${meta.ringColor}` : `border-zinc-300 bg-zinc-50 ${meta.ringColor}`}`}>
            <button onClick={() => { setDraftText(''); setActiveAddingCategory(category); }} className={`w-11 h-11 rounded-full flex items-center justify-center transition hover:scale-105 ${darkMode ? 'bg-[#282A2C] hover:bg-[#383A3D] text-white' : 'bg-white hover:bg-zinc-100 text-zinc-900 shadow'}`}><Plus className="w-5 h-5" /></button>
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
        <div className="rounded-2xl border border-[#8AB4F8]/40 bg-[#8AB4F8]/10 p-3 flex flex-wrap items-center gap-3">
          <img src={incomingImage.previewUrl} alt="Incoming" className="w-12 h-12 rounded-xl object-cover" />
          <div className="text-xs flex-1 min-w-[180px]"><div className="font-semibold">Image imported from Chat</div><div className="text-zinc-400">Pin it to a Whisk slot:</div></div>
          <div className="flex items-center gap-1.5">
            {(['subject', 'scene', 'style'] as WhiskCategory[]).map((cat) => (
              <button key={cat} onClick={() => { handlePinImageToCategory(incomingImage, cat); onClearIncomingImage(); }} className="px-3 py-1.5 rounded-full bg-[#1E1F20] text-xs font-medium capitalize border border-[#333537]">+ {cat}</button>
            ))}
            <button onClick={onClearIncomingImage} className="p-1.5 text-zinc-400"><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300 text-xs font-medium mb-2">
            <Sparkles className="w-3.5 h-3.5" /> Whisk Studio • Created by NAHIM
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold">Remix <span className="gemini-gradient-text">Subject, Scene &amp; Style</span></h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setStrictLockAll((v) => !v)} className={`px-3.5 py-2 rounded-full border text-xs font-medium flex items-center gap-1.5 transition ${strictLockAll ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' : 'border-[#333537] text-zinc-400'}`}>
            {strictLockAll ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />} {strictLockAll ? 'Reference Lock: ON' : 'Reference Lock: OFF'}
          </button>
          <button onClick={() => { handleRandomPreset('subject'); handleRandomPreset('scene'); handleRandomPreset('style'); }} className="px-4 py-2 rounded-full border border-[#333537] hover:bg-white/5 text-xs font-medium flex items-center gap-2">
            <Dices className="w-4 h-4 text-[#8AB4F8]" /> Surprise Me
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
          <button key={st} onClick={() => setCards((prev) => [...prev.filter((c) => c.category !== 'style'), { id: crypto.randomUUID(), category: 'style', text: st }])} className={`px-2.5 py-1 rounded-full text-[11px] border transition ${darkMode ? 'bg-[#1E1F20] border-[#333537] text-zinc-300' : 'bg-zinc-100 border-zinc-200 text-zinc-700'}`}>+ {st}</button>
        ))}
      </div>

      <div className={`rounded-3xl border p-4 space-y-3 ${darkMode ? 'bg-[#1E1F20] border-[#333537]' : 'bg-white border-zinc-200 shadow-sm'}`}>
        <div className="flex items-center gap-2">
          <input type="text" value={extraPrompt} onChange={(e) => setExtraPrompt(e.target.value)} placeholder="Extra details (action, pose, lighting)..." className="flex-1 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-zinc-500" />
          <button onClick={handleEnhanceExtra} disabled={enhancing || !extraPrompt.trim()} className="px-3 py-1.5 rounded-full bg-purple-500/15 text-purple-300 text-xs flex items-center gap-1 disabled:opacity-40">
            <Sparkles className={`w-3.5 h-3.5 ${enhancing ? 'animate-spin' : ''}`} /> Enhance
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs ${darkMode ? 'bg-[#131314] border-[#333537]' : 'bg-zinc-100 border-zinc-300'}`}>
            <span className="text-zinc-500 text-[11px]">Seed</span>
            <input type="number" value={seedInput} onChange={(e) => setSeedInput(e.target.value)} placeholder="Auto" className="w-20 bg-transparent text-xs outline-none" />
            <button onClick={() => setSeedInput(String(Math.floor(Math.random() * 99999999)))} className="text-zinc-400 hover:text-white"><Dices className="w-3.5 h-3.5" /></button>
            <button onClick={() => setLockSeed((s) => !s)} className={lockSeed ? 'text-[#8AB4F8]' : 'text-zinc-500'}>{lockSeed ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}</button>
          </div>

          <select value={resolutionTier} onChange={(e) => onChangeResolution(e.target.value as ResolutionTier)} className={`px-3 py-2 rounded-full text-xs font-semibold border outline-none ${darkMode ? 'bg-[#131314] border-purple-500/40 text-purple-200' : 'bg-zinc-100 border-zinc-300 text-zinc-800'}`}>
            {RESOLUTION_TIERS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>

          <select value={aspectRatio} onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)} className={`px-3 py-2 rounded-full text-xs font-medium border outline-none ${darkMode ? 'bg-[#131314] border-[#333537] text-zinc-200' : 'bg-zinc-100 border-zinc-300 text-zinc-800'}`}>
            {ASPECT_RATIOS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>

          <select value={imageModel} onChange={(e) => onChangeImageModel(e.target.value)} className={`px-3 py-2 rounded-full text-xs font-medium border outline-none ${darkMode ? 'bg-[#131314] border-[#333537] text-zinc-200' : 'bg-zinc-100 border-zinc-300 text-zinc-800'}`}>
            {IMAGE_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>

          <button onClick={handleGenerateWhisk} disabled={loading} className="ml-auto px-6 py-2.5 rounded-full gemini-sparkle-bg text-white text-sm font-semibold flex items-center gap-2 hover:opacity-95 transition disabled:opacity-50 shadow-lg">
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Whisking...</> : <><Wand2 className="w-4 h-4" /> Whisk It</>}
          </button>
        </div>

        <input type="text" value={negativePrompt} onChange={(e) => setNegativePrompt(e.target.value)} placeholder="Negative prompt (avoid: blurry, watermark, extra fingers)..." className={`w-full px-3.5 py-2 rounded-2xl text-xs border outline-none ${darkMode ? 'bg-[#131314] border-[#333537] placeholder:text-zinc-600' : 'bg-zinc-50 border-zinc-200'}`} />
      </div>

      {error && <div className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-300">{error}</div>}

      {(selectedGen || loading) && (
        <div className={`rounded-3xl border p-5 space-y-4 ${darkMode ? 'bg-[#1E1F20] border-[#333537]' : 'bg-white border-zinc-200 shadow-sm'}`}>
          {loading ? (
            <div className="h-80 rounded-2xl bg-[#131314] flex flex-col items-center justify-center gap-3 animate-pulse">
              <Sparkles className="w-8 h-8 text-[#8AB4F8] animate-spin" />
              <p className="text-sm text-zinc-400">Creating {resolutionTier} Whisk artwork...</p>
            </div>
          ) : (
            selectedGen && (
              <div className={`grid gap-6 items-start ${isDesktopView ? 'grid-cols-12' : 'grid-cols-1 lg:grid-cols-12'}`}>
                <div className={`${isDesktopView ? 'col-span-7' : 'lg:col-span-7'} rounded-2xl overflow-hidden bg-black/40 border border-white/10`}>
                  <img src={selectedGen.image.previewUrl} alt={selectedGen.promptSummary} className="w-full max-h-[520px] object-contain mx-auto" />
                </div>
                <div className={`${isDesktopView ? 'col-span-5' : 'lg:col-span-5'} space-y-4`}>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Whisk Output • {selectedGen.resolutionTier || resolutionTier}</span>
                      {selectedGen.seed !== undefined && (
                        <button onClick={() => { setSeedInput(String(selectedGen.seed)); setLockSeed(true); }} className="px-2.5 py-0.5 rounded-full bg-blue-500/15 text-[#8AB4F8] text-[11px] flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Seed: {selectedGen.seed}
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-zinc-200 leading-relaxed">{selectedGen.promptSummary}</p>
                    {selectedGen.caption && <p className="text-xs text-zinc-400 mt-2">{selectedGen.caption}</p>}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => downloadImage(selectedGen.image, `whisk-${selectedGen.resolutionTier || resolutionTier}-${selectedGen.id.slice(0, 6)}.png`, selectedGen.resolutionTier || resolutionTier)} className="px-3.5 py-2 rounded-full bg-white text-zinc-900 text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-200">
                      <Download className="w-3.5 h-3.5" /> Save {selectedGen.resolutionTier || resolutionTier}
                    </button>
                    {(['subject', 'scene', 'style'] as WhiskCategory[]).map((cat) => (
                      <button key={cat} onClick={() => handlePinImageToCategory(selectedGen.image, cat, '')} className="px-3 py-2 rounded-full border border-[#333537] hover:bg-white/10 text-xs capitalize flex items-center gap-1"><Plus className="w-3 h-3" /> {cat}</button>
                    ))}
                  </div>

                  <form onSubmit={handleRefine} className="pt-2 border-t border-[#333537] space-y-2">
                    <label className="block text-xs font-medium text-zinc-400">Edit / Refine (keeps reference locked)</label>
                    <div className="flex gap-2">
                      <input type="text" value={refineText} onChange={(e) => setRefineText(e.target.value)} placeholder="e.g., 'Change sky to sunset'" className={`flex-1 px-3.5 py-2 rounded-full text-xs border outline-none ${darkMode ? 'bg-[#131314] border-[#333537]' : 'bg-zinc-50 border-zinc-300'}`} />
                      <button type="submit" disabled={refining || !refineText.trim()} className="px-4 py-2 rounded-full bg-[#8AB4F8] text-zinc-950 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40">
                        {refining ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Edit
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="space-y-3 pb-6">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Account History ({history.length} Backed Up)</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {history.map((item) => (
              <div key={item.id} className={`group relative rounded-2xl overflow-hidden border aspect-square transition ${selectedGen?.id === item.id ? 'border-[#8AB4F8] ring-2 ring-[#8AB4F8]/30' : 'border-[#333537]'}`}>
                <button onClick={() => setSelectedGen(item)} className="w-full h-full block"><img src={item.image.previewUrl} alt={item.promptSummary} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" /></button>
                <button onClick={() => onDeleteGeneration(item.id)} className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-red-500"><Trash2 className="w-3 h-3" /></button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
