export type AppMode = 'chat' | 'whisk';

export type AspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';

export type WhiskCategory = 'subject' | 'scene' | 'style';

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
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
}

export interface WhiskCardItem {
  id: string;
  category: WhiskCategory;
  text: string;
  image?: ImageAttachment;
}

export interface WhiskGeneration {
  id: string;
  image: ImageAttachment;
  caption: string;
  promptSummary: string;
  aspectRatio: AspectRatio;
  model: string;
  createdAt: number;
}
