export type AppMode = 'chat' | 'whisk' | 'flow' | 'gallery';
export type AspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4' | '21:9' | '3:2' | '2:3' | '4:5';
export type ResolutionTier = 'HD' | 'FHD' | 'UHD' | '2K' | '4K' | '8K';
export type RealismStyle = 'candid' | 'photo' | 'cinematic' | 'anime' | '3d' | 'art' | 'none';
export type WhiskCategory = 'subject' | 'scene' | 'style';
export type GemId = string;
export type IdentityLockMode = 'body-and-face' | 'face-custom-body' | 'full-person' | 'off';

export type FlowModeType = 'text-to-video' | 'frames-to-video' | 'ingredients';
export type FlowCameraMotion = 'auto' | 'dolly-in' | 'pan-left' | 'pan-right' | 'orbit' | 'handheld' | 'static';

export interface UserPreferences {
  chatModel: string;
  imageModel: string;
  resolutionTier: ResolutionTier;
  aspectRatio: AspectRatio;
  realismMode: RealismStyle;
  cameraPreset: string;
  seedInput: string;
  lockSeed: boolean;
  activeGemId: string;
  isImageGenMode: boolean;
  identityLockMode: IdentityLockMode;
  cameraBody: string;
  lightingPreset: string;
  shotFraming: string;
  colorGrade: string;
  bodyBuild: string;
  skinTone: string;
  guidanceScale: number;
  negativePrompt: string;
  autoTranslateBangla: boolean;
  strictLockAll: boolean;
  googleDriveAutoBackup: boolean;
  activeSessionId: string | null;
}

export interface CustomApiProvider {
  id: string;
  name: string;
  kind: 'text' | 'image';
  endpoint: string;
  apiKey: string;
  modelId: string;
  dailyLimitLabel?: string;
  enabled: boolean;
}

export interface TieredModelItem {
  id: string;
  label: string;
  group: 'auto' | 'chat' | 'image';
  costLabel: string;
  supportsLock?: boolean;
}

export interface CompanyTierGroup {
  companyId: string;
  companyName: string;
  limitBadge: string;
  kind: 'Chat & Vision' | 'Image Studio' | 'Chat + Image' | 'Custom API';
  models: TieredModelItem[];
}

export interface ProCameraOptions {
  cameraBody?: string;
  lightingPreset?: string;
  shotFraming?: string;
  colorGrade?: string;
  bodyBuild?: string;
  skinTone?: string;
  guidanceScale?: number;
  negativePrompt?: string;
  identityLockMode?: IdentityLockMode;
  hasPoseDressRef?: boolean;
  autoTranslateBangla?: boolean;
}

export interface UsageUpdate {
  provider: 'gemini' | 'cloudflare' | 'pollinations' | 'groq' | 'openrouter' | 'ovh' | 'horde' | 'custom';
  model: string;
  costLabel: string;
  cfNeuronsSpent?: number;
  geminiTokensSpent?: number;
  pollinationsBalance?: number | null;
  pollinationsDelta?: number | null;
  groqRemainingReq?: number | null;
  groqRemainingTokens?: number | null;
  openrouterRemainingReq?: number | null;
  openrouterLimitReq?: number | null;
}

export interface UsageLedger {
  cfUtcDate: string;
  cfUsedNeurons: number;
  cfDailyLimit: number;
  cfLastDelta: number | null;
  pollinationsBalance: number | null;
  pollinationsLastDelta: number | null;
  geminiUtcDate: string;
  geminiUsedTokens: number;
  geminiRequests: number;
  geminiLastTokens: number | null;
  groqRemainingReq: number | null;
  groqRemainingTokens: number | null;
  openrouterRemainingReq: number | null;
  openrouterLimitReq: number | null;
  lastEventLabel: string | null;
}

export interface CustomGem {
  id: string;
  name: string;
  badge: string;
  systemInstruction: string;
}

export interface ImageAdjustments {
  brightness: number;
  contrast: number;
  saturate: number;
  warmth: number;
}

export interface ImageAttachment {
  mimeType: string;
  data: string;
  previewUrl: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  images?: ImageAttachment[];
  timestamp: number;
  isError?: boolean;
  modelUsed?: string;
  usageLabel?: string;
  seedUsed?: number;
  resolutionTier?: ResolutionTier;
  aspectRatio?: AspectRatio;
  feedback?: 'up' | 'down';
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
  pinned?: boolean;
  gemId?: GemId;
}

export interface WhiskCardItem {
  id: string;
  category: WhiskCategory;
  text: string;
  image?: ImageAttachment;
  locked?: boolean;
}

export interface WhiskGeneration {
  id: string;
  image: ImageAttachment;
  caption: string;
  promptSummary: string;
  aspectRatio: AspectRatio;
  resolutionTier?: ResolutionTier;
  model: string;
  usageLabel?: string;
  seed?: number;
  createdAt: number;
}

export interface FlowGeneration {
  id: string;
  videoUrl: string;
  mimeType: string;
  thumbnail?: ImageAttachment;
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  resolution: '720p' | '1080p';
  cameraMotion: FlowCameraMotion;
  engineUsed: string;
  usageLabel?: string;
  interactionId?: string;
  createdAt: number;
}
