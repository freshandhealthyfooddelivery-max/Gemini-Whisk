import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Send, ImagePlus, Sparkles, Download, Layers, X, Wand2, Pencil, Copy,
  Check, RotateCcw, Volume2, Mic, Square, Lock, Unlock, Dices, Sliders,
} from 'lucide-react';
import { AspectRatio, ChatMessage, ChatSession, GemId, ImageAttachment, ResolutionTier } from '../types';
import {
  ASPECT_RATIOS, CHAT_MODELS, enhancePromptWithGemini, GEM_PERSONAS,
  generateChatImage, IMAGE_MODELS, RESOLUTION_TIERS, streamGeminiChat,
} from '../services/gemini';
import { downloadImage, fileToOptimizedAttachment } from '../utils/image';
import { GeminiSparkle } from './GeminiSparkle';

interface ChatViewProps {
  user: User;
  apiKey: string;
  chatModel: string;
  imageModel: string;
  resolutionTier: ResolutionTier;
  aspectRatio: AspectRatio;
  onChangeChatModel: (model: string) => void;
  onChangeImageModel: (model: string) => void;
  onChangeResolution: (tier: ResolutionTier) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  session: ChatSession | null;
  activeGem: GemId;
  onUpdateMessages: (messages: ChatMessage[], firstPrompt?: string) => void;
  onOpenWhiskWithImage: (image: ImageAttachment) => void;
  onSwitchToWhisk: () => void;
  darkMode: boolean;
  isDesktopView?: boolean;
}

const STARTER_PROMPTS = [
  { title: 'Generate an image', prompt: 'Create an ultra-realistic glowing glass treehouse library in a misty forest at twilight', imageMode: true },
  { title: 'Ask in Bangla', prompt: 'একটি সুন্দর ভবিষ্যতের ঢাকা শহরের ছবি তৈরি করে দাও, নিয়নের আলোয়', imageMode: true },
  { title: 'Code & Logic', prompt: 'Write a clean modern React search filter component with TypeScript.', imageMode: false },
];

export function ChatView({
  user, apiKey, chatModel, imageModel, resolutionTier, aspectRatio,
  onChangeChatModel, onChangeImageModel, onChangeResolution, onChangeAspectRatio,
  session, activeGem, onUpdateMessages, onOpenWhiskWithImage, onSwitchToWhisk,
  darkMode, isDesktopView = false,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ImageAttachment[]>([]);
  const [isImageGenMode, setIsImageGenMode] = useState(false);
  const [showStudioBar, setShowStudioBar] = useState(true);
  const [seedInput, setSeedInput] = useState('');
  const [lockSeed, setLockSeed] = useState(false);
  const [lockRefImage, setLockRefImage] = useState(true);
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
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const messages = session?.messages ?? [];
  const firstName = user.displayName?.split(' ')[0] || 'there';

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  const handleAttach = async (e: React.ChangeEvent<HTMLInputElement>, isEdit = false) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const converted = await Promise.all(files.map((f) => fileToOptimizedAttachment(f, 480)));
    if (isEdit) setEditDraftImages((prev) => [...prev, ...converted]);
    else setAttachments((prev) => [...prev, ...converted]);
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
      const better = await enhancePromptWithGemini(apiKey, input.trim());
      setInput(better);
    } finally {
      setEnhancing(false);
    }
  };

  const executePrompt = async (params: {
    historyPrefix: ChatMessage[];
    promptText: string;
    promptImages: ImageAttachment[];
    useImageGen: boolean;
  }) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: params.promptText || 'Analyze this image',
      images: params.promptImages.length ? params.promptImages : undefined,
      timestamp: Date.now(),
    };
    const modelMsgId = crypto.randomUUID();
    const initialModelMsg: ChatMessage = {
      id: modelMsgId,
      role: 'model',
      text: params.useImageGen ? `Generating ${resolutionTier} image...` : 'Thinking...',
      timestamp: Date.now(),
      modelUsed: params.useImageGen ? imageModel : chatModel,
    };

    const baseMessages = [...params.historyPrefix, userMsg];
    onUpdateMessages([...baseMessages, initialModelMsg], userMsg.text);
    setIsSending(true);

    try {
      const numericSeed = seedInput.trim() !== '' && !Number.isNaN(Number(seedInput)) ? Number(seedInput) : undefined;
      if (params.useImageGen) {
        const result = await generateChatImage({
          apiKey, model: imageModel, prompt: userMsg.text, attachments: params.promptImages,
          aspectRatio, resolutionTier, seed: numericSeed, strictLock: lockRefImage && params.promptImages.length > 0, signal: controller.signal,
        });
        if (result.seed !== undefined && !lockSeed) setSeedInput(String(result.seed));
        onUpdateMessages([...baseMessages, { ...initialModelMsg, text: result.text || 'Generated image:', images: result.images, seedUsed: result.seed, resolutionTier, aspectRatio }]);
      } else {
        const result = await streamGeminiChat({
          apiKey, model: chatModel, history: params.historyPrefix, prompt: userMsg.text,
          attachments: params.promptImages, gemId: activeGem, imageModel, aspectRatio, resolutionTier, seed: numericSeed, signal: controller.signal,
          onChunk: (partial) => onUpdateMessages([...baseMessages, { ...initialModelMsg, text: partial }]),
        });
        if (result.seed !== undefined && !lockSeed) setSeedInput(String(result.seed));
        onUpdateMessages([...baseMessages, {
          ...initialModelMsg,
          text: result.text,
          images: result.images,
          seedUsed: result.seed,
          resolutionTier: result.images?.length ? resolutionTier : undefined,
          aspectRatio: result.images?.length ? aspectRatio : undefined,
        }]);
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
    const useImageGen = overrideImageMode ?? isImageGenMode;
    if ((!text && attachments.length === 0) || isSending) return;
    const currentAttachments = [...attachments];
    if (!overridePrompt) setInput('');
    setAttachments([]);
    await executePrompt({ historyPrefix: messages, promptText: text, promptImages: currentAttachments, useImageGen });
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
    await executePrompt({ historyPrefix, promptText: nextText, promptImages: nextImgs, useImageGen: wasImg });
  };

  const handleRegenerateResponse = async (modelMsgIndex: number) => {
    const prevUserIndex = modelMsgIndex - 1;
    const prevUser = messages[prevUserIndex];
    if (!prevUser || prevUser.role !== 'user') return;
    const wasImage = Boolean(messages[modelMsgIndex]?.images?.length) || isImageGenMode;
    await executePrompt({ historyPrefix: messages.slice(0, prevUserIndex), promptText: prevUser.text, promptImages: prevUser.images ?? [], useImageGen: wasImage });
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

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <select value={chatModel} onChange={(e) => onChangeChatModel(e.target.value)} className={`px-3 py-1.5 rounded-xl text-xs font-medium outline-none cursor-pointer ${darkMode ? 'bg-[#1E1F20] text-zinc-200 border border-[#333537]' : 'bg-zinc-100 text-zinc-800 border border-zinc-200'}`}>
            {CHAT_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          {activeGem !== 'default' && (
            <span className="px-2.5 py-1 rounded-full text-[11px] bg-[#8AB4F8]/15 text-[#8AB4F8] border border-[#8AB4F8]/30">{GEM_PERSONAS[activeGem].name}</span>
          )}
        </div>
        <button onClick={onSwitchToWhisk} className="px-3 py-1.5 rounded-full text-xs font-medium bg-purple-500/15 text-purple-300 border border-purple-500/30 hover:bg-purple-500/25 flex items-center gap-1.5 transition">
          <Layers className="w-3.5 h-3.5" /> Whisk Studio
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        <div className="max-w-3xl mx-auto">
          {messages.length === 0 ? (
            <div className="pt-5 pb-8 space-y-7">
              <div>
                <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight"><span className="gemini-gradient-text">Hello, {firstName}</span></h1>
                <p className="text-lg sm:text-xl text-zinc-500 mt-2">Ask anything or describe any image — Gemini creates it instantly.</p>
              </div>
              <div className={`grid gap-3 ${isDesktopView ? 'grid-cols-4' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'}`}>
                {STARTER_PROMPTS.map((item) => (
                  <button key={item.title} onClick={() => handleSend(item.prompt, item.imageMode)} className={`text-left p-4 rounded-2xl border transition flex flex-col justify-between gap-4 ${darkMode ? 'bg-[#1E1F20] border-[#333537] hover:bg-[#282A2C]' : 'bg-zinc-50 border-zinc-200 hover:bg-zinc-100'}`}>
                    <span className="text-xs font-medium leading-relaxed">{item.prompt}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#8AB4F8]">
                      {item.imageMode ? <><Wand2 className="w-3.5 h-3.5" /> Create Image</> : <><Sparkles className="w-3.5 h-3.5" /> Try prompt</>}
                    </span>
                  </button>
                ))}
                <button onClick={onSwitchToWhisk} className={`text-left p-4 rounded-2xl border transition flex flex-col justify-between gap-4 ${darkMode ? 'bg-[#1E1F20] border-purple-500/30 hover:bg-purple-500/10' : 'bg-purple-50 border-purple-200 hover:bg-purple-100'}`}>
                  <span className="text-xs font-medium leading-relaxed">Mix Subject, Scene &amp; Style with reference locks in Whisk Studio.</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-purple-400 font-semibold"><Layers className="w-3.5 h-3.5" /> Launch Whisk</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <input ref={editFileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => handleAttach(e, true)} />
              {messages.map((msg, idx) => {
                const isEditing = editingMsgId === msg.id;
                return (
                  <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'model' && (
                      <div className="w-8 h-8 rounded-full bg-[#1E1F20] border border-[#333537] flex items-center justify-center shrink-0 mt-1"><GeminiSparkle className="w-4 h-4" /></div>
                    )}
                    <div className={`max-w-[88%] space-y-2 ${msg.role === 'user' ? 'items-end flex flex-col' : ''}`}>
                      {isEditing ? (
                        <div className={`w-full min-w-[260px] sm:min-w-[420px] rounded-3xl border p-3 space-y-3 ${darkMode ? 'bg-[#1E1F20] border-[#8AB4F8]' : 'bg-zinc-100 border-blue-500'}`}>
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
                          <textarea rows={3} autoFocus value={editDraftText} onChange={(e) => setEditDraftText(e.target.value)} className="w-full bg-transparent text-sm outline-none resize-none" />
                          <div className="flex items-center justify-between gap-2">
                            <button onClick={() => editFileRef.current?.click()} className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs flex items-center gap-1"><ImagePlus className="w-3.5 h-3.5" /> Image</button>
                            <div className="flex items-center gap-2">
                              <button onClick={() => setEditingMsgId(null)} className="px-3 py-1.5 rounded-full text-xs text-zinc-400">Cancel</button>
                              <button onClick={() => submitEditedMessage(idx)} className="px-4 py-1.5 rounded-full bg-[#8AB4F8] text-zinc-950 text-xs font-semibold">Update</button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className={`rounded-3xl px-4 py-3 text-sm leading-relaxed space-y-3 ${msg.role === 'user' ? (darkMode ? 'bg-[#282A2C] text-white' : 'bg-blue-600 text-white') : msg.isError ? 'bg-red-500/10 border border-red-500/30 text-red-300' : ''}`}>
                            {msg.images && msg.images.length > 0 && (
                              <div className="space-y-2">
                                {msg.images.map((img, i) => (
                                  <div key={i} className="rounded-2xl overflow-hidden border border-white/10 bg-black/30 max-w-md">
                                    <img src={img.previewUrl} alt="Attachment" className="w-full max-h-96 object-contain" />
                                    {msg.role === 'model' && (
                                      <div className="p-2 flex flex-wrap items-center gap-1.5 bg-black/40">
                                        <button onClick={() => downloadImage(img, `gemini-${msg.resolutionTier || resolutionTier}-${i}.png`, msg.resolutionTier || resolutionTier)} className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs flex items-center gap-1 text-white">
                                          <Download className="w-3 h-3" /> Save {msg.resolutionTier || resolutionTier}
                                        </button>
                                        <button onClick={() => onOpenWhiskWithImage(img)} className="px-3 py-1 rounded-full bg-purple-500/20 hover:bg-purple-500/35 text-xs flex items-center gap-1 text-purple-200">
                                          <Layers className="w-3 h-3" /> Whisk
                                        </button>
                                        {msg.seedUsed !== undefined && (
                                          <button onClick={() => { setSeedInput(String(msg.seedUsed)); setLockSeed(true); setShowStudioBar(true); }} className="px-2.5 py-1 rounded-full bg-blue-500/20 text-[11px] text-blue-200 flex items-center gap-1">
                                            <Lock className="w-3 h-3" /> {msg.seedUsed}
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {msg.text && <div className="whitespace-pre-wrap break-words">{msg.text}</div>}
                          </div>

                          <div className="flex items-center gap-1 px-1 text-zinc-500">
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

      <div className="px-4 sm:px-6 safe-bottom pt-2">
        <div className="max-w-3xl mx-auto">
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => handleAttach(e, false)} />
          <div className={`rounded-3xl border p-3 transition ${darkMode ? 'bg-[#1E1F20] border-[#333537] focus-within:border-[#8AB4F8]/60' : 'bg-zinc-100 border-zinc-300 focus-within:border-blue-500'}`}>
            {attachments.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 mb-2 px-1">
                {attachments.map((att, idx) => (
                  <div key={idx} className="relative">
                    <img src={att.previewUrl} alt="Upload" className="w-14 h-14 rounded-xl object-cover border border-white/15" />
                    <button onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-black text-white flex items-center justify-center"><X className="w-3 h-3" /></button>
                  </div>
                ))}
                <button onClick={() => setLockRefImage((v) => !v)} className={`px-2.5 py-1 rounded-full text-[11px] font-medium border flex items-center gap-1 ${lockRefImage ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'border-white/15 text-zinc-400'}`}>
                  {lockRefImage ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />} {lockRefImage ? 'Ref Locked' : 'Loose Ref'}
                </button>
              </div>
            )}

            {(showStudioBar || isImageGenMode) && (
              <div className="flex flex-wrap items-center gap-1.5 pb-2.5 mb-2 border-b border-white/10">
                <select value={imageModel} onChange={(e) => onChangeImageModel(e.target.value)} className="px-2.5 py-1 rounded-full text-[11px] bg-[#131314] border border-[#333537] outline-none">
                  {IMAGE_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
                <select value={resolutionTier} onChange={(e) => onChangeResolution(e.target.value as ResolutionTier)} className="px-2.5 py-1 rounded-full text-[11px] bg-[#131314] border border-purple-500/40 text-purple-200 font-semibold outline-none">
                  {RESOLUTION_TIERS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <select value={aspectRatio} onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)} className="px-2.5 py-1 rounded-full text-[11px] bg-[#131314] border border-[#333537] outline-none">
                  {ASPECT_RATIOS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
                <div className="flex items-center gap-1 bg-[#131314] border border-[#333537] rounded-full px-2.5 py-1">
                  <span className="text-[10px] text-zinc-400">Seed</span>
                  <input type="number" value={seedInput} onChange={(e) => setSeedInput(e.target.value)} placeholder="Auto" className="w-16 bg-transparent text-[11px] outline-none" />
                  <button onClick={() => setSeedInput(String(Math.floor(Math.random() * 99999999)))} title="Random Seed" className="text-zinc-400 hover:text-white"><Dices className="w-3 h-3" /></button>
                  <button onClick={() => setLockSeed((s) => !s)} title="Lock Seed" className={lockSeed ? 'text-[#8AB4F8]' : 'text-zinc-500'}>
                    {lockSeed ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            )}

            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
              placeholder={isImageGenMode ? 'Describe the image you want to create...' : 'Ask Gemini anything or request an image...'}
              className="w-full bg-transparent px-2 py-1 text-sm outline-none resize-none placeholder:text-zinc-500 max-h-40"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap items-center gap-1">
                <button onClick={() => fileRef.current?.click()} className="p-2 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white" title="Attach image"><ImagePlus className="w-4 h-4" /></button>
                <button onClick={handleVoiceInput} className={`p-2 rounded-full transition ${listening ? 'bg-red-500/20 text-red-400 animate-pulse' : 'hover:bg-white/10 text-zinc-400 hover:text-white'}`} title="Voice input"><Mic className="w-4 h-4" /></button>
                <button onClick={() => setVoiceLang((l) => (l === 'bn-BD' ? 'en-US' : 'bn-BD'))} className="px-2 py-1 rounded-full text-[10px] border border-[#333537] text-zinc-400 hover:text-white">
                  {voiceLang === 'bn-BD' ? 'BN' : 'EN'}
                </button>
                <button onClick={handleEnhanceInput} disabled={enhancing || !input.trim()} className="px-2.5 py-1.5 rounded-full text-xs text-purple-300 hover:bg-purple-500/15 flex items-center gap-1 disabled:opacity-35" title="Enhance prompt">
                  <Sparkles className={`w-3.5 h-3.5 ${enhancing ? 'animate-spin' : ''}`} /> Enhance
                </button>
                <button onClick={() => setShowStudioBar((s) => !s)} className={`px-2.5 py-1.5 rounded-full text-xs flex items-center gap-1 border ${showStudioBar ? 'bg-white/10 border-white/20 text-white' : 'border-transparent text-zinc-400'}`}>
                  <Sliders className="w-3.5 h-3.5" /> Seed &amp; 8K
                </button>
                <button onClick={() => setIsImageGenMode((v) => !v)} className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 border ${isImageGenMode ? 'bg-[#8AB4F8]/20 text-[#8AB4F8] border-[#8AB4F8]/50' : 'border-transparent hover:bg-white/10 text-zinc-400'}`}>
                  <Wand2 className="w-3.5 h-3.5" /> Create image
                </button>
              </div>

              {isSending ? (
                <button onClick={handleStop} title="Stop" className="p-2.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/40"><Square className="w-4 h-4 fill-current" /></button>
              ) : (
                <button onClick={() => handleSend()} disabled={!input.trim() && attachments.length === 0} className="p-2.5 rounded-full bg-[#8AB4F8] text-zinc-950 hover:opacity-90 disabled:opacity-35"><Send className="w-4 h-4" /></button>
              )}
            </div>
          </div>

          <p className="text-[11px] text-center text-zinc-500 mt-2">
            Gemini can make mistakes. • Created by <span className="font-semibold text-[#8AB4F8]">NAHIM</span>
          </p>
        </div>
      </div>
    </div>
  );
}
