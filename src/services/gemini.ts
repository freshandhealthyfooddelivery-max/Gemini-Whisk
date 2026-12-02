export const CHAT_MODELS = [
  { id: 'auto', label: '✨ Auto (Gemini → Groq → Cloudflare)' },
  // --- Google Gemini ---
  { id: 'gemini-4-hydrogen', label: 'Google • Gemini 4 Hydrogen (Fast & Smart)' },
  { id: 'gemini-3.8-flash', label: 'Google • Gemini 3.8 Flash (Coding & Logic)' },
  { id: 'gemini-3.5-flash-lite', label: 'Google • Gemini 3.5 Flash-Lite' },
  // --- Groq LPU (Active 2026 Models) ---
  { id: 'groq:openai/gpt-oss-120b', label: 'Groq • GPT-OSS 120B (500 tok/s • 1K/day)' },
  { id: 'groq:qwen/qwen3.8-27b', label: 'Groq • Qwen 3.8 27B (Vision + Reasoning)' },
  { id: 'groq:openai/gpt-oss-20b', label: 'Groq • GPT-OSS 20B (1,000 tok/s • Fast)' },
  { id: 'groq:openai/gpt-oss-safeguard-20b', label: 'Groq • GPT-OSS Safeguard 20B' },
  // --- Cloudflare Workers AI ---
  { id: '@cf/google/gemma-4-26b-a4b-it', label: 'Cloudflare • Gemma 4 26B' },
] as const;
