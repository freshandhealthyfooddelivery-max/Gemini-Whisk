export type AppMode = 'chat' | 'whisk' | 'gallery';
export type AspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4' | '21:9' | '3:2' | '2:3' | '4:5';
export type ResolutionTier = 'HD' | 'FHD' | 'UHD' | '2K' | '4K' | '8K';
export type RealismStyle = 'photo' | 'cinematic' | 'anime' | '3d' | 'art' | 'none';
export type WhiskCategory = 'subject' | 'scene' | 'style';
export type GemId = string;

export interface CustomGem {
  id: string;
  name: string;
  badge: string;
  systemInstruction: string;
}

export interface ImageAdjustments {
  brightness: number; // 100 default
  contrast: number;   // 100 default
  saturate: number;   // 100 default
  warmth: number;     // 0 default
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
  seed?: number;
  createdAt: number;
}
