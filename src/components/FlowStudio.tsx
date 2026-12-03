import React, { useEffect, useRef, useState } from 'react';
import {
  Clapperboard, Download, Film, ImagePlus, Loader2, Lock, Play, Sparkles,
  Trash2, UserCheck, Video, X,
} from 'lucide-react';
import {
  FlowCameraMotion, FlowGeneration, FlowModeType, IdentityLockMode, ImageAttachment,
} from '../types';
import {
  enhancePromptWithGemini, FLOW_MODELS, IDENTITY_LOCK_MODES,
  pollFlowVideoStatus, startFlowVideo,
} from '../services/gemini';
import { fileToOptimizedAttachment } from '../utils/image';
import { renderFlowMotionVideo } from '../utils/flowRenderer';

interface FlowStudioProps {
  apiKey: string;
  history: FlowGeneration[];
  onSaveGeneration: (gen: FlowGeneration) => void;
  onDeleteGeneration: (id: string) => void;
  incomingImage: ImageAttachment | null;
  onClearIncomingImage: () => void;
  darkMode: boolean;
}

const CAMERA_MOTIONS: Array<{ value: FlowCameraMotion; label: string }> = [
  { value: 'auto', label: 'Auto Camera' },
  { value: 'dolly-in', label: 'Dolly Zoom In' },
  { value: 'pan-left', label: 'Pan Left' },
  { value: 'pan-right', label: 'Pan Right' },
  { value: 'orbit', label: '3D Orbit' },
  { value: 'handheld', label: 'Handheld Realism' },
  { value: 'static', label: 'Locked Tripod' },
];

export function FlowStudio({
  apiKey, history, onSaveGeneration, onDeleteGeneration,
  incomingImage, onClearIncomingImage, darkMode,
}: FlowStudioProps) {
  const [flowMode, setFlowMode] = useState<FlowModeType>('text-to-video');
  const [flowModel, setFlowModel] = useState('auto');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [durationSec, setDurationSec] = useState(6);
  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [cameraMotion, setCameraMotion] = useState<FlowCameraMotion>('dolly-in');

  const [lockedPerson, setLockedPerson] = useState<ImageAttachment | null>(null);
  const [identityLockMode, setIdentityLockMode] = useState<IdentityLockMode>('body-and-face');
  const [refImages, setRefImages] = useState<ImageAttachment[]>([]);

  const [loading, setLoading] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [enhancing, setEnhancing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeGen, setActiveGen] = useState<FlowGeneration | null>(history[0] ?? null);
  const [editInstruction, setEditInstruction] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);
  const lockPersonRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (incomingImage) {
      setLockedPerson(incomingImage);
      setFlowMode('frames-to-video');
      onClearIncomingImage();
    }
  }, [incomingImage, onClearIncomingImage]);

  const handleAttach = async (e: React.ChangeEvent<HTMLInputElement>, isLockSlot = false) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const converted = await Promise.all(files.map((f) => fileToOptimizedAttachment(f, 504)));
    if (isLockSlot) {
      setLockedPerson(converted[0]);
      if (identityLockMode === 'off') setIdentityLockMode('body-and-face');
    } else {
      setRefImages((prev) => [...prev, ...converted].slice(0, 5));
    }
  };

  const handleEnhance = async () => {
    if (!prompt.trim() || enhancing) return;
    setEnhancing(true);
    try {
      setPrompt(await enhancePromptWithGemini(apiKey, prompt));
    } finally {
      setEnhancing(false);
    }
  };

  const runVideoJob = async (jobPrompt: string, prevInteractionId?: string) => {
    setError(null);
    setLoading(true);
    setStatusLabel('Starting Flow engine...');

    const lockActive = identityLockMode !== 'off';
    const allRefs: ImageAttachment[] = [];
    if (lockActive && lockedPerson) allRefs.push(lockedPerson);
    allRefs.push(...refImages);

    try {
      const startRes = await startFlowVideo({
        apiKey,
        model: flowModel,
        prompt: jobPrompt,
        aspectRatio,
        durationSec,
        resolution,
        cameraMotion,
        identityLockMode: lockActive && lockedPerson ? identityLockMode : 'off',
        refImages: allRefs,
        previousInteractionId: prevInteractionId,
      });

      let finalVideoUrl = '';
      let finalMime = 'video/mp4';
      const finalInteractionId = startRes.interactionId;
      let thumb: ImageAttachment | undefined = allRefs[0];

      if (startRes.status === 'completed' && startRes.mode === 'video' && startRes.videoBase64) {
        finalMime = startRes.mimeType || 'video/mp4';
        finalVideoUrl = `data:${finalMime};base64,${startRes.videoBase64}`;
      } else if (startRes.status === 'processing' && startRes.interactionId) {
        setStatusLabel(`Rendering via ${startRes.engineUsed}...`);
        for (let i = 0; i < 36; i++) {
          await new Promise((r) => setTimeout(r, 4000));
          const poll = await pollFlowVideoStatus(apiKey, startRes.interactionId);
          if (poll.status === 'completed' && poll.videoBase64) {
            finalMime = poll.mimeType || 'video/mp4';
            finalVideoUrl = `data:${finalMime};base64,${poll.videoBase64}`;
            break;
          }
        }
        if (!finalVideoUrl) throw new Error('Video rendering timed out. Try a shorter clip.');
      } else if (startRes.mode === 'storyboard' && startRes.frames?.length) {
        setStatusLabel('Composing Flow Motion video...');
        thumb = startRes.frames[0];
        const rendered = await renderFlowMotionVideo({
          frames: startRes.frames,
          aspectRatio,
          durationSec,
          cameraMotion,
        });
        finalVideoUrl = rendered.videoUrl;
        finalMime = rendered.mimeType;
      }

      const gen: FlowGeneration = {
        id: crypto.randomUUID(),
        videoUrl: finalVideoUrl,
        mimeType: finalMime,
        thumbnail: thumb,
        prompt: jobPrompt,
        aspectRatio,
        durationSec,
        resolution,
        cameraMotion,
        engineUsed: startRes.engineUsed,
        interactionId: finalInteractionId,
        createdAt: Date.now(),
      };
      setActiveGen(gen);
      onSaveGeneration(gen);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Flow video generation failed.');
    } finally {
      setLoading(false);
      setStatusLabel('');
    }
  };

  const handleGenerate = () => {
    if (!prompt.trim() && !(identityLockMode !== 'off' && lockedPerson) && refImages.length === 0) {
      setError('Enter a video scene prompt or attach a locked person / frame.');
      return;
    }
    runVideoJob(prompt.trim() || 'Animate this exact person naturally with smooth cinematic motion');
  };

  const handleDownloadVideo = (gen: FlowGeneration) => {
    const a = document.createElement('a');
    a.href = gen.videoUrl;
    a.download = `triflow-video-${gen.id.slice(0, 6)}.${gen.mimeType.includes('mp4') ? 'mp4' : 'webm'}`;
    a.click();
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5 max-w-6xl w-full mx-auto space-y-5 safe-bottom">
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => handleAttach(e, false)} />
      <input ref={lockPersonRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handleAttach(e, true)} />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-500/30 text-teal-300 text-xs font-medium mb-2">
            <Clapperboard className="w-3.5 h-3.5" /> Google Flow Filmmaking Studio
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold">
            Direct <span className="gemini-gradient-text">AI Video &amp; Scenes</span>
          </h1>
        </div>

        <select
          value={flowModel}
          onChange={(e) => setFlowModel(e.target.value)}
          className={`px-3.5 py-2 rounded-full text-xs font-medium border outline-none ${darkMode ? 'bg-[#1E1F20] border-[#333537] text-zinc-200' : 'bg-zinc-100 border-zinc-300'}`}
        >
          {FLOW_MODELS.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>
      </div>

      <div className={`p-1 rounded-2xl grid grid-cols-3 gap-1 max-w-lg ${darkMode ? 'bg-[#1E1F20] border border-[#333537]' : 'bg-zinc-200'}`}>
        {[
          { id: 'text-to-video', label: 'Text to Video', icon: Film },
          { id: 'frames-to-video', label: 'Frames to Video', icon: Video },
          { id: 'ingredients', label: 'Ingredients (Refs)', icon: Sparkles },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = flowMode === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setFlowMode(tab.id as FlowModeType)}
              className={`py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                active ? 'bg-[#8AB4F8]/20 text-[#8AB4F8] border border-[#8AB4F8]/40' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>

      <div className={`rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-2 ${darkMode ? 'bg-[#1E1F20] border-amber-500/30' : 'bg-amber-50 border-amber-200'}`}>
        <div className="flex items-center gap-2.5">
          {lockedPerson && identityLockMode !== 'off' ? (
            <div className="relative">
              <img src={lockedPerson.previewUrl} alt="Locked person" className="w-11 h-11 rounded-xl object-cover border border-amber-400/60" />
              <button onClick={() => setLockedPerson(null)} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black text-white flex items-center justify-center"><X className="w-2.5 h-2.5" /></button>
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center"><Lock className="w-4 h-4" /></div>
          )}
          <div>
            <div className="text-xs font-semibold text-amber-300">100% Person Identity Lock (Flow)</div>
            <div className="text-[11px] text-zinc-400">Keep the main person unchanged while changing outfit, pose &amp; video scene</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={identityLockMode}
            onChange={(e) => setIdentityLockMode(e.target.value as IdentityLockMode)}
            className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#131314] border border-[#333537] text-amber-200 outline-none max-w-[220px]"
          >
            {IDENTITY_LOCK_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <button
            onClick={() => lockPersonRef.current?.click()}
            className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-medium flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5" /> {lockedPerson ? 'Change Person' : 'Lock Person'}
          </button>
        </div>
      </div>

      <div className={`rounded-3xl border p-4 space-y-3 ${darkMode ? 'bg-[#1E1F20] border-[#333537]' : 'bg-white border-zinc-200 shadow-sm'}`}>
        {flowMode !== 'text-to-video' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>{flowMode === 'frames-to-video' ? 'Extra Scene / End Frame References' : 'Extra Scene & Style Ingredients'}</span>
              <button onClick={() => fileRef.current?.click()} className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center gap-1.5">
                <ImagePlus className="w-3.5 h-3.5" /> Add Frame
              </button>
            </div>
            {refImages.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {refImages.map((img, i) => (
                  <div key={i} className="relative">
                    <img src={img.previewUrl} alt="Ref" className="w-20 h-20 rounded-xl object-cover border border-white/15" />
                    <button onClick={() => setRefImages((p) => p.filter((_, idx) => idx !== i))} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-black text-white flex items-center justify-center"><X className="w-3 h-3" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe your cinematic scene, dress, body language, action, lighting, and sound..."
          className="w-full bg-transparent px-2 py-1 text-sm outline-none resize-none placeholder:text-zinc-500"
        />

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
          <button onClick={handleEnhance} disabled={enhancing || !prompt.trim()} className="px-3 py-1.5 rounded-full bg-purple-500/15 text-purple-300 text-xs flex items-center gap-1 disabled:opacity-40">
            <Sparkles className={`w-3.5 h-3.5 ${enhancing ? 'animate-spin' : ''}`} /> Enhance
          </button>

          <select value={cameraMotion} onChange={(e) => setCameraMotion(e.target.value as FlowCameraMotion)} className="px-3 py-1.5 rounded-full text-xs bg-[#131314] border border-[#333537] outline-none">
            {CAMERA_MOTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>

          <select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16')} className="px-3 py-1.5 rounded-full text-xs bg-[#131314] border border-[#333537] outline-none">
            <option value="16:9">16:9 Landscape</option>
            <option value="9:16">9:16 Reels / Shorts</option>
          </select>

          <select value={durationSec} onChange={(e) => setDurationSec(Number(e.target.value))} className="px-3 py-1.5 rounded-full text-xs bg-[#131314] border border-[#333537] outline-none">
            <option value={4}>4s Clip</option>
            <option value={6}>6s Clip</option>
            <option value={8}>8s Clip</option>
            <option value={12}>12s Clip</option>
          </select>

          <select value={resolution} onChange={(e) => setResolution(e.target.value as '720p' | '1080p')} className="px-3 py-1.5 rounded-full text-xs bg-[#131314] border border-[#333537] outline-none">
            <option value="720p">720p HD</option>
            <option value="1080p">1080p FHD</option>
          </select>

          <button onClick={handleGenerate} disabled={loading} className="ml-auto px-5 py-2 rounded-full gemini-sparkle-bg text-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50 shadow-lg">
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> {statusLabel || 'Generating...'}</> : <><Play className="w-4 h-4 fill-current" /> Create Video</>}
          </button>
        </div>
      </div>

      {error && <div className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-300">{error}</div>}

      {(activeGen || loading) && (
        <div className={`rounded-3xl border p-5 space-y-4 ${darkMode ? 'bg-[#1E1F20] border-[#333537]' : 'bg-white border-zinc-200 shadow-sm'}`}>
          {loading ? (
            <div className="h-72 rounded-2xl bg-[#131314] flex flex-col items-center justify-center gap-3 animate-pulse">
              <Film className="w-8 h-8 text-teal-400 animate-spin" />
              <p className="text-sm text-zinc-400">{statusLabel || 'Directing your video scene...'}</p>
            </div>
          ) : (
            activeGen && (
              <div className="space-y-4">
                <div className="rounded-2xl overflow-hidden bg-black border border-white/10">
                  <video src={activeGen.videoUrl} controls autoPlay loop playsInline className="w-full max-h-[480px] mx-auto" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-teal-300 font-medium">
                      {activeGen.engineUsed} • {activeGen.aspectRatio} • {activeGen.durationSec}s
                    </div>
                    <p className="text-sm text-zinc-200">{activeGen.prompt}</p>
                  </div>
                  <button onClick={() => handleDownloadVideo(activeGen)} className="px-4 py-2 rounded-full bg-white text-zinc-950 text-xs font-semibold flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5" /> Save Video
                  </button>
                </div>

                {activeGen.interactionId && (
                  <div className="flex gap-2 pt-2 border-t border-white/10">
                    <input
                      type="text"
                      value={editInstruction}
                      onChange={(e) => setEditInstruction(e.target.value)}
                      placeholder="Conversational Flow edit (e.g., 'Extend by 5s with sunset lighting')..."
                      className="flex-1 px-3.5 py-2 rounded-full text-xs bg-[#131314] border border-[#333537] outline-none"
                    />
                    <button
                      onClick={() => {
                        if (!editInstruction.trim()) return;
                        const txt = editInstruction.trim();
                        setEditInstruction('');
                        runVideoJob(txt, activeGen.interactionId);
                      }}
                      className="px-4 py-2 rounded-full bg-[#8AB4F8] text-zinc-950 text-xs font-semibold"
                    >
                      Edit / Extend
                    </button>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="space-y-3 pb-6">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Flow Clips ({history.length})</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {history.map((item) => (
              <div key={item.id} className={`rounded-2xl border overflow-hidden relative group ${activeGen?.id === item.id ? 'border-teal-400' : 'border-[#333537] bg-[#1E1F20]'}`}>
                <button onClick={() => setActiveGen(item)} className="w-full block text-left">
                  <video src={item.videoUrl} className="w-full h-36 object-cover bg-black" muted />
                  <div className="p-2.5 text-xs truncate text-zinc-300">{item.prompt}</div>
                </button>
                <button onClick={() => onDeleteGeneration(item.id)} className="absolute top-2 right-2 p-1.5 rounded-full bg-black/75 text-white opacity-0 group-hover:opacity-100 hover:bg-red-500">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
   }
