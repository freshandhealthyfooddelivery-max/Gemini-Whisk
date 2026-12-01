import React, { useRef, useState } from 'react';
import {
  X, ZoomIn, ZoomOut, RotateCcw, Download, Layers, Lock, Sliders,
} from 'lucide-react';
import { ImageAdjustments, ImageAttachment, ResolutionTier } from '../types';
import { downloadImage } from '../utils/image';

export interface LightboxItem {
  image: ImageAttachment;
  title?: string;
  seed?: number;
  tier?: ResolutionTier;
}

interface ImageLightboxProps {
  item: LightboxItem | null;
  onClose: () => void;
  onUseSeed?: (seed: number) => void;
  onSendToWhisk?: (image: ImageAttachment) => void;
}

const DEFAULT_ADJ: ImageAdjustments = { brightness: 100, contrast: 100, saturate: 100, warmth: 0 };

export function ImageLightbox({ item, onClose, onUseSeed, onSendToWhisk }: ImageLightboxProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [showEditor, setShowEditor] = useState(false);
  const [adj, setAdj] = useState<ImageAdjustments>(DEFAULT_ADJ);

  const dragStart = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null);
  const lastTap = useRef(0);

  if (!item) return null;

  const resetView = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchStart.current = { dist, scale };
      dragStart.current = null;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTap.current < 260) {
        if (scale > 1.1) resetView();
        else setScale(2.5);
      }
      lastTap.current = now;
      if (scale > 1) {
        dragStart.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          ox: offset.x,
          oy: offset.y,
        };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStart.current) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const next = Math.min(5, Math.max(1, pinchStart.current.scale * (dist / pinchStart.current.dist)));
      setScale(next);
      if (next <= 1.05) setOffset({ x: 0, y: 0 });
    } else if (e.touches.length === 1 && dragStart.current && scale > 1) {
      setOffset({
        x: dragStart.current.ox + (e.touches[0].clientX - dragStart.current.x),
        y: dragStart.current.oy + (e.touches[0].clientY - dragStart.current.y),
      });
    }
  };

  const handleTouchEnd = () => {
    pinchStart.current = null;
    dragStart.current = null;
  };

  const filterCss = `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturate}%) sepia(${Math.max(0, adj.warmth)}%)`;
  const tier = item.tier || 'FHD';

  return (
    <div className="fixed inset-0 z-[60] bg-black/95 flex flex-col text-white select-none">
      {/* Top Bar */}
      <div className="safe-top px-4 py-3 flex items-center justify-between bg-black/60 backdrop-blur border-b border-white/10">
        <div className="min-w-0 flex-1 pr-3">
          <div className="text-xs font-medium truncate">{item.title || 'Generated Image'}</div>
          <div className="text-[10px] text-zinc-400">
            Zoom: {scale.toFixed(1)}x • Pinch or double-tap to zoom
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={() => setScale((s) => Math.max(1, s - 0.5))} className="p-2 rounded-full bg-white/10 hover:bg-white/20"><ZoomOut className="w-4 h-4" /></button>
          <button onClick={() => setScale((s) => Math.min(5, s + 0.5))} className="p-2 rounded-full bg-white/10 hover:bg-white/20"><ZoomIn className="w-4 h-4" /></button>
          <button onClick={resetView} className="p-2 rounded-full bg-white/10 hover:bg-white/20"><RotateCcw className="w-4 h-4" /></button>
          <button onClick={() => { resetView(); setAdj(DEFAULT_ADJ); onClose(); }} className="p-2 rounded-full bg-white/15 hover:bg-red-500/40"><X className="w-5 h-5" /></button>
        </div>
      </div>

      {/* Interactive Zoomable Canvas */}
      <div
        className="flex-1 overflow-hidden flex items-center justify-center touch-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={(e) => {
          const delta = e.deltaY < 0 ? 0.25 : -0.25;
          setScale((s) => {
            const next = Math.min(5, Math.max(1, s + delta));
            if (next === 1) setOffset({ x: 0, y: 0 });
            return next;
          });
        }}
      >
        <img
          src={item.image.previewUrl}
          alt={item.title || 'Preview'}
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            filter: filterCss,
          }}
          className="max-w-full max-h-full object-contain transition-transform duration-75"
          draggable={false}
        />
      </div>

      {/* Live Color & Sharpness Editor */}
      {showEditor && (
        <div className="px-5 py-3 bg-[#1E1F20] border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <div className="flex justify-between text-zinc-400"><span>Brightness</span><span>{adj.brightness}%</span></div>
            <input type="range" min={60} max={150} value={adj.brightness} onChange={(e) => setAdj({ ...adj, brightness: Number(e.target.value) })} className="w-full" />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-zinc-400"><span>Contrast</span><span>{adj.contrast}%</span></div>
            <input type="range" min={60} max={160} value={adj.contrast} onChange={(e) => setAdj({ ...adj, contrast: Number(e.target.value) })} className="w-full" />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-zinc-400"><span>Saturation</span><span>{adj.saturate}%</span></div>
            <input type="range" min={0} max={180} value={adj.saturate} onChange={(e) => setAdj({ ...adj, saturate: Number(e.target.value) })} className="w-full" />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-zinc-400"><span>Warmth</span><span>{adj.warmth}%</span></div>
            <input type="range" min={0} max={50} value={adj.warmth} onChange={(e) => setAdj({ ...adj, warmth: Number(e.target.value) })} className="w-full" />
          </label>
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="safe-bottom px-4 py-3 bg-black/80 backdrop-blur border-t border-white/10 flex flex-wrap items-center justify-center gap-2">
        <button onClick={() => setShowEditor((s) => !s)} className={`px-3.5 py-2 rounded-full text-xs font-medium flex items-center gap-1.5 border ${showEditor ? 'bg-[#8AB4F8]/20 text-[#8AB4F8] border-[#8AB4F8]/50' : 'bg-white/10 border-white/15'}`}>
          <Sliders className="w-3.5 h-3.5" /> Color Adjust
        </button>

        {item.seed !== undefined && onUseSeed && (
          <button onClick={() => { onUseSeed(item.seed!); onClose(); }} className="px-3.5 py-2 rounded-full bg-blue-500/20 text-blue-200 border border-blue-500/30 text-xs flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" /> Seed: {item.seed}
          </button>
        )}

        {onSendToWhisk && (
          <button onClick={() => { onSendToWhisk(item.image); onClose(); }} className="px-3.5 py-2 rounded-full bg-purple-500/25 text-purple-200 border border-purple-500/40 text-xs flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" /> Remix in Whisk
          </button>
        )}

        <button onClick={() => downloadImage(item.image, `nahim-${tier}-${Date.now()}.png`, tier, adj)} className="px-4 py-2 rounded-full bg-white text-zinc-950 text-xs font-semibold flex items-center gap-1.5">
          <Download className="w-3.5 h-3.5" /> Save {tier}
        </button>
      </div>
    </div>
  );
}
