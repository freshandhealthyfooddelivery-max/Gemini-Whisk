import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Send,
  ImagePlus,
  Sparkles,
  Download,
  Layers,
  X,
  Loader2,
  Wand2,
} from 'lucide-react';
import {
  AspectRatio,
  ChatMessage,
  ChatSession,
  ImageAttachment,
} from '../types';
import {
  CHAT_MODELS,
  generateChatImage,
  streamGeminiChat,
} from '../services/gemini';
import { downloadImage, fileToOptimizedAttachment } from '../utils/image';
import { GeminiSparkle } from './GeminiSparkle';

interface ChatViewProps {
  user: User;
  apiKey: string;
  chatModel: string;
  imageModel: string;
  onChangeChatModel: (model: string) => void;
  session: ChatSession | null;
  onUpdateMessages: (messages: ChatMessage[], firstPrompt?: string) => void;
  onOpenWhiskWithImage: (image: ImageAttachment) => void;
  onSwitchToWhisk: () => void;
  darkMode: boolean;
  isDesktopView?: boolean;
}

const STARTER_PROMPTS = [
  {
    title: 'Generate a cinematic image',
    prompt: 'Create a cozy glass treehouse library in a misty redwood forest at dusk',
    imageMode: true,
  },
  {
    title: 'Explain a complex topic',
    prompt: 'Explain how transformers and attention work using a restaurant kitchen analogy.',
    imageMode: false,
  },
  {
    title: 'Write & refactor code',
    prompt: 'Write a clean React hook for debouncing search inputs with TypeScript.',
    imageMode: false,
  },
];

export function ChatView({
  user,
  apiKey,
  chatModel,
  imageModel,
  onChangeChatModel,
  session,
  onUpdateMessages,
  onOpenWhiskWithImage,
  onSwitchToWhisk,
  darkMode,
  isDesktopView = false,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ImageAttachment[]>([]);
  const [isImageGenMode, setIsImageGenMode] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
  const [isSending, setIsSending] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const messages = session?.messages ?? [];
  const firstName = user.displayName?.split(' ')[0] || 'there';

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  const handleAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const converted = await Promise.all(
      files.map((f) => fileToOptimizedAttachment(f))
    );
    setAttachments((prev) => [...prev, ...converted]);
  };

  const handleSend = async (
    overridePrompt?: string,
    overrideImageMode?: boolean
  ) => {
    const text = (overridePrompt ?? input).trim();
    const useImageGen = overrideImageMode ?? isImageGenMode;

    if ((!text && attachments.length === 0) || isSending) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: text || 'Analyze this image',
      images: attachments.length ? attachments : undefined,
      timestamp: Date.now(),
    };

    const currentAttachments = [...attachments];
    if (!overridePrompt) setInput('');
    setAttachments([]);
    setIsSending(true);

    const modelMsgId = crypto.randomUUID();
    const initialModelMsg: ChatMessage = {
      id: modelMsgId,
      role: 'model',
      text: useImageGen ? 'Generating image...' : 'Thinking...',
      timestamp: Date.now(),
      modelUsed: useImageGen ? imageModel : chatModel,
    };

    const baseMessages = [...messages, userMsg];
    onUpdateMessages([...baseMessages, initialModelMsg], userMsg.text);

    try {
      if (useImageGen) {
        const result = await generateChatImage({
          apiKey,
          model: imageModel,
          prompt: userMsg.text,
          attachments: currentAttachments,
          aspectRatio,
        });

        const completed: ChatMessage = {
          ...initialModelMsg,
          text: result.text || 'Here is your generated image:',
          images: result.images,
        };
        onUpdateMessages([...baseMessages, completed]);
      } else {
        const fullText = await streamGeminiChat({
          apiKey,
          model: chatModel,
          history: messages,
          prompt: userMsg.text,
          attachments: currentAttachments,
          onChunk: (partial) => {
            onUpdateMessages([
              ...baseMessages,
              { ...initialModelMsg, text: partial },
            ]);
          },
        });
        onUpdateMessages([
          ...baseMessages,
          { ...initialModelMsg, text: fullText },
        ]);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Something went wrong.';
      onUpdateMessages([
        ...baseMessages,
        {
          ...initialModelMsg,
          text: message,
          isError: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-4 sm:px-6 py-2.5 flex items-center justify-between border-b border-transparent">
        <select
          value={chatModel}
          onChange={(e) => onChangeChatModel(e.target.value)}
          className={`px-3 py-1.5 rounded-xl text-xs font-medium outline-none cursor-pointer ${
            darkMode
              ? 'bg-[#1E1F20] text-zinc-200 border border-[#333537]'
              : 'bg-zinc-100 text-zinc-800 border border-zinc-200'
          }`}
        >
          {CHAT_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>

        <button
          onClick={onSwitchToWhisk}
          className="px-3 py-1.5 rounded-full text-xs font-medium bg-purple-500/15 text-purple-300 border border-purple-500/30 hover:bg-purple-500/25 flex items-center gap-1.5 transition"
        >
          <Layers className="w-3.5 h-3.5" />
          Open Whisk Studio
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto">
          {messages.length === 0 ? (
            <div className="pt-8 pb-8 space-y-10">
              <div>
                <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight">
                  <span className="gemini-gradient-text">Hello, {firstName}</span>
                </h1>
                <p className="text-xl sm:text-2xl text-zinc-500 mt-2 font-normal">
                  How can I help you create today?
                </p>
              </div>

              <div
                className={`grid gap-3 ${
                  isDesktopView
                    ? 'grid-cols-4'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                }`}
              >
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    onClick={() => handleSend(item.prompt, item.imageMode)}
                    className={`text-left p-4 rounded-2xl border transition flex flex-col justify-between gap-4 ${
                      darkMode
                        ? 'bg-[#1E1F20] border-[#333537] hover:bg-[#282A2C]'
                        : 'bg-zinc-50 border-zinc-200 hover:bg-zinc-100'
                    }`}
                  >
                    <span className="text-xs font-medium leading-relaxed">
                      {item.prompt}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#8AB4F8]">
                      {item.imageMode ? (
                        <>
                          <Wand2 className="w-3.5 h-3.5" /> Image Gen
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" /> Try prompt
                        </>
                      )}
                    </span>
                  </button>
                ))}

                <button
                  onClick={onSwitchToWhisk}
                  className={`text-left p-4 rounded-2xl border transition flex flex-col justify-between gap-4 ${
                    darkMode
                      ? 'bg-[#1E1F20] border-purple-500/30 hover:bg-purple-500/10'
                      : 'bg-purple-50 border-purple-200 hover:bg-purple-100'
                  }`}
                >
                  <span className="text-xs font-medium leading-relaxed">
                    Mix a Subject, Scene &amp; Style with reference images in Whisk Studio.
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-purple-400 font-semibold">
                    <Layers className="w-3.5 h-3.5" /> Launch Whisk
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3.5 ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {msg.role === 'model' && (
                    <div className="w-8 h-8 rounded-full bg-[#1E1F20] border border-[#333537] flex items-center justify-center shrink-0 mt-1">
                      <GeminiSparkle className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-3xl px-4 py-3 text-sm leading-relaxed space-y-3 ${
                      msg.role === 'user'
                        ? darkMode
                          ? 'bg-[#282A2C] text-white'
                          : 'bg-blue-600 text-white'
                        : msg.isError
                        ? 'bg-red-500/10 border border-red-500/30 text-red-300'
                        : ''
                    }`}
                  >
                    {msg.text && (
                      <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                    )}

                    {msg.images && msg.images.length > 0 && (
                      <div className="space-y-2">
                        {msg.images.map((img, i) => (
                          <div
                            key={i}
                            className="rounded-2xl overflow-hidden border border-white/10 bg-black/30 max-w-md"
                          >
                            <img
                              src={img.previewUrl}
                              alt="Attachment"
                              className="w-full max-h-96 object-contain"
                            />
                            {msg.role === 'model' && (
                              <div className="p-2 flex items-center gap-2 bg-black/40">
                                <button
                                  onClick={() => downloadImage(img, `gemini-${i}.png`)}
                                  className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs flex items-center gap-1 text-white"
                                >
                                  <Download className="w-3 h-3" />
                                  Save / Share
                                </button>
                                <button
                                  onClick={() => onOpenWhiskWithImage(img)}
                                  className="px-3 py-1 rounded-full bg-purple-500/20 hover:bg-purple-500/35 text-xs flex items-center gap-1 text-purple-200"
                                >
                                  <Layers className="w-3 h-3" />
                                  Remix in Whisk
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </div>

      <div className="px-4 sm:px-6 pb-5 pt-2">
        <div className="max-w-3xl mx-auto">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={handleAttach}
          />

          <div
            className={`rounded-3xl border p-3 transition ${
              darkMode
                ? 'bg-[#1E1F20] border-[#333537] focus-within:border-[#8AB4F8]/60'
                : 'bg-zinc-100 border-zinc-300 focus-within:border-blue-500'
            }`}
          >
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2.5 px-1">
                {attachments.map((att, idx) => (
                  <div key={idx} className="relative group">
                    <img
                      src={att.previewUrl}
                      alt="Upload preview"
                      className="w-14 h-14 rounded-xl object-cover border border-white/15"
                    />
                    <button
                      onClick={() =>
                        setAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-black text-white flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                isImageGenMode
                  ? 'Describe the image you want to generate...'
                  : 'Ask Gemini anything...'
              }
              className="w-full bg-transparent px-2 py-1.5 text-sm outline-none resize-none placeholder:text-zinc-500 max-h-40"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => fileRef.current?.click()}
                  title="Attach image"
                  className="p-2 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white transition"
                >
                  <ImagePlus className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setIsImageGenMode((v) => !v)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition border ${
                    isImageGenMode
                      ? 'bg-[#8AB4F8]/20 text-[#8AB4F8] border-[#8AB4F8]/50'
                      : 'border-transparent hover:bg-white/10 text-zinc-400'
                  }`}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Create image
                </button>

                {isImageGenMode && (
                  <select
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                    className="px-2.5 py-1 rounded-full text-xs bg-[#131314] border border-[#333537] outline-none"
                  >
                    <option value="1:1">1:1</option>
                    <option value="16:9">16:9</option>
                    <option value="9:16">9:16</option>
                    <option value="4:3">4:3</option>
                    <option value="3:4">3:4</option>
                  </select>
                )}
              </div>

              <button
                onClick={() => handleSend()}
                disabled={isSending || (!input.trim() && attachments.length === 0)}
                className="p-2.5 rounded-full bg-[#8AB4F8] text-zinc-950 hover:opacity-90 disabled:opacity-35 transition"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-center text-zinc-500 mt-2">
            Gemini can make mistakes. • Created by{' '}
            <span className="font-semibold text-[#8AB4F8]">NAHIM</span>
          </p>
        </div>
      </div>
    </div>
  );
          }
