import { GoogleGenAI, Part } from '@google/genai';
import { getFirebaseIdToken } from '../lib/firebase';
import {
  AspectRatio,
  ChatMessage,
  CustomGem,
  FlowCameraMotion,
  ImageAttachment,
  RealismStyle,
  ResolutionTier,
  UsageUpdate,
  WhiskCardItem,
} from '../types';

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

export const IMAGE_MODELS = [
  { id: 'auto', label: '✨ Auto (Smart Fallback • Best Free Quality)' },

  // --- Cloudflare Workers AI (Low → Ultra with Neuron Cost) ---
  { id: '@cf/black-forest-labs/flux-1-schnell', label: 'CF • Low: FLUX.1 Schnell (~58 N | ~170/day)' },
  { id: '@cf/bytedance/stable-diffusion-xl-lightning', label: 'CF • Low: SDXL Lightning (~80 N)' },
  { id: '@cf/black-forest-labs/flux-2-klein-4b', label: 'CF • Med: FLUX.2 Klein 4B (~150 N + Ref)' },
  { id: '@cf/leonardo/phoenix-1.0', label: 'CF • Med: Leonardo Phoenix 1.0 (~250 N)' },
  { id: '@cf/black-forest-labs/flux-2-klein-9b', label: 'CF • High: FLUX.2 Klein 9B (~450 N + Ref)' },
  { id: '@cf/leonardo/lucid-origin', label: 'CF • High: Leonardo Lucid Origin (~5,820 N)' },
  { id: '@cf/black-forest-labs/flux-2-dev', label: 'CF • Ultra: FLUX.2 Dev Pro (~3,000 N + Ref)' },

  // --- Pollinations.ai (Low → Ultra with Pollen Cost) ---
  { id: 'pollinations:flux', label: 'Pollinations • Fast: FLUX (~0.002 Pollen)' },
  { id: 'pollinations:zimage', label: 'Pollinations • Med: Z-Image (~0.004 Pollen)' },
  { id: 'pollinations:seedream', label: 'Pollinations • High: Seedream (~0.03 Pollen)' },
  { id: 'pollinations:gptimage', label: 'Pollinations • High: GPT Image (~0.04 Pollen)' },
  { id: 'pollinations:nanobanana', label: 'Pollinations • Ultra: Nano Banana (~0.04 Pollen)' },

  // --- Google Native (Billing Tier) ---
  { id: 'gemini-nano-banana-2.1', label: 'Google • Ultra: Nano Banana 2.1 (Billing)' },
  { id: 'gemini-3-pro-image', label: 'Google • Ultra: Nano Banana Pro (Billing)' },
  { id: 'imagen-4.0-generate-001', label: 'Google • Ultra: Imagen 4 (Billing)' },
] as const;

export const FLOW_MODELS = [
  { id: 'auto', label: '✨ Auto (Omni → Flow Motion Storyboard)' },
  { id: 'gemini-omni-1.2-flash', label: 'Google Gemini Omni 1.2 Flash (Audio + Video)' },
  { id: 'f
