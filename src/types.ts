export type AppMode = 'chat' | 'whisk';
export type AspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
export type WhiskCategory = 'subject' | 'scene' | 'style';
export type GemId = 'default' | 'coding' | 'writer' | 'translator' | 'prompt_pro';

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
  model: string;
  seed?: number;
  createdAt: number;
}
