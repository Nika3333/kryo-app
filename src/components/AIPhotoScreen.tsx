import { ArrowRight, Camera, ChevronLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { kryoApi } from '../api/client';
import type { ScreenId, VisionDetectedItem } from '../types';
import { FoodBadge } from './FoodBadge';

interface AIPhotoScreenProps {
  onNavigate: (screen: ScreenId) => void;
  onLogVisionMeal: (items: VisionDetectedItem[]) => Promise<void>;
}

const PLATE_PRESETS = [
  { key: 'salmon', label: 'Salmon Plate' },
  { key: 'chicken', label: 'Chicken Bowl' },
  { key: 'breakfast', label: 'Eggs & Toast' }
];

export function AIPhotoScreen({ onNavigate, onLogVisionMeal }: AIPhotoScreenProps) {
  const [items, setItems] = useState<VisionDetectedItem[]>([]);
  const [activePreset, setActivePreset] = useState('salmon');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function runVisionAnalysis(opts: { preset?: string; filename?: string; imageBase64?: string }) {
    setAnalyzing(true);
    try {
      const res = await kryoApi.analyzeMealVision(opts);
      setItems(res.items);
    } finally {
      setAnalyzing(false);
    }
  }

  useEffect(() => {
    runVisionAnalysis({ preset: 'salmon' });
  }, []);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      setPreviewUrl(dataUrl);
      runVisionAnalysis({ filename: file.name, imageBase64: dataUrl });
    };
    reader.readAsDataURL(file);
  };

  const selectedItems = items.filter(i => i.selected);
  const totalAiKcal = selectedItems.reduce(
    (sum, i) => sum + Math.round((i.grams / 100) * i.kcalPer100),
    0
  );

  const toggleItem = (idx: number) => {
    setItems(prev => prev.map((it, i) => (i === idx ? { ...it, selected: !it.selected } : it)));
  };

  const adjustGrams = (idx: number, delta: number) => {
    setItems(prev =>
      prev.map((it, i) => (i === idx ? { ...it, grams: Math.max(10, it.grams + delta) } : it))
    );
  };

  const setGramsExact = (idx: number, val: number) => {
    setItems(prev =>
      prev.map((it, i) => (i === idx ? { ...it, grams: Math.max(10, val || 10) } : it))
    );
  };

  return (
    <div className="flex flex-col min-h-full bg-frost">
      {/* ZONE A: CAMERA PLATE VIEWPORT WITH PHOSPHOR DUOTONE OBJECTS & BOUNDING BOXES */}
      <div className="relative h-64 bg-obsidian overflow-hidden shrink-0 flex flex-col items-center justify-center">
        {previewUrl && (
          <img
            src={previewUrl}
            alt="Uploaded meal preview"
            className="absolute inset-0 w-full h-full object-cover opacity-50"
          />
        )}

        {/* Camera Grid Overlay */}
        <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none opacity-15">
          <div className="border-r border-b border-white" />
          <div className="border-r border-b border-white" />
          <div className="border-b border-white" />
          <div className="border-r border-b border-white" />
          <div className="border-r border-b border-white" />
          <div className="border-b border-white" />
          <div className="border-r border-white" />
          <div className="border-r border-white" />
          <div />
        </div>

        {/* Top Camera HUD Bar */}
        <div className="absolute top-3 left-4 right-4 flex items-center justify-between z-10">
          <button
            onClick={() => onNavigate('add-meal')}
            className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center backdrop-blur"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
          </button>
          <div className="px-3 py-1 rounded-full bg-obsidian/90 border border-cobalt-ice/40 text-cobalt-ice text-[10px] font-mono font-bold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cobalt-ice animate-ping" />
            {analyzing ? 'ANALYZING PLATE...' : `AI VISION · ${items.length} ITEMS LOCKED`}
          </div>
          <button
            onClick={() => fileRef.current?.click()}
            title="Upload meal photo"
            className="w-8 h-8 rounded-full bg-cobalt text-white flex items-center justify-center shadow"
          >
            <Camera className="w-4 h-4 stroke-[2.2]" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoSelect}
            className="hidden"
          />
        </div>

        {/* Stylized Plate Circle with Phosphor Duotone Food Icons Inside Bounding Boxes */}
        <div className="relative w-48 h-48 rounded-full bg-obsidian-slate/85 border-2 border-slate-700/80 flex items-center justify-center mt-4 shadow-inner">
          <div className="w-36 h-36 rounded-full border border-slate-700/50" />

          {items[0] && (
            <div className="ai-box-lock absolute -left-5 top-4 px-3 py-2 border-2 border-cobalt-ice rounded-2xl bg-cobalt-ice/15 backdrop-blur-xs flex items-center justify-center">
              <span className="absolute -top-4 left-0 px-1.5 py-0.5 rounded bg-cobalt-ice text-obsidian font-mono text-[9px] font-extrabold shadow whitespace-nowrap">
                {items[0].name.split(',')[0].split(' ').slice(-1)[0]} · {items[0].confidence}%
              </span>
              <i className={`ph-duotone ${items[0].art} text-3xl text-white`} />
            </div>
          )}

          {items[1] && (
            <div className="ai-box-lock absolute -right-5 top-6 px-3 py-2 border-2 border-cobalt rounded-2xl bg-cobalt/20 backdrop-blur-xs flex items-center justify-center">
              <span className="absolute -top-4 right-0 px-1.5 py-0.5 rounded bg-cobalt text-white font-mono text-[9px] font-extrabold shadow whitespace-nowrap">
                {items[1].name.split(' ')[0]} · {items[1].confidence}%
              </span>
              <i className={`ph-duotone ${items[1].art} text-3xl text-cobalt-ice`} />
            </div>
          )}

          {items[2] && (
            <div className="ai-box-lock absolute bottom-1 px-4 py-1.5 border-2 border-white/80 rounded-2xl bg-white/10 backdrop-blur-xs flex items-center justify-center">
              <span className="absolute -bottom-3.5 px-1.5 py-0.5 rounded bg-obsidian border border-white/25 text-white font-mono text-[9px] font-bold whitespace-nowrap">
                {items[2].name.split(' ').slice(-1)[0]} · {items[2].confidence}%
              </span>
              <i className={`ph-duotone ${items[2].art} text-3xl text-white`} />
            </div>
          )}
        </div>

        {/* Preset Plate Switcher */}
        <div className="absolute bottom-2 left-3 right-3 flex justify-center gap-1.5 z-10">
          {PLATE_PRESETS.map(p => (
            <button
              key={p.key}
              onClick={() => {
                setPreviewUrl(null);
                setActivePreset(p.key);
                runVisionAnalysis({ preset: p.key });
              }}
              className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold transition ${
                activePreset === p.key && !previewUrl
                  ? 'bg-cobalt text-white'
                  : 'bg-white/10 text-slate-300 hover:bg-white/20'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* ZONE B & C: SEGMENTED INGREDIENT CARDS WITH SLIDER + BATCH LOG */}
      <div className="flex-1 p-4 space-y-3">
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="text-base font-extrabold text-obsidian">Detected Plate Items</h2>
            <p className="text-xs text-slate-500">Slide or tap to adjust depth-estimated grams</p>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-obsidian text-white font-mono text-sm font-extrabold">
            {totalAiKcal} <span className="text-[10px] text-cobalt-ice font-normal">kcal</span>
          </div>
        </div>

        <div className="space-y-2.5">
          {items.map((item, idx) => {
            const itemKcal = Math.round((item.grams / 100) * item.kcalPer100);
            const itemP = ((item.grams / 100) * item.pPer100).toFixed(1);
            return (
              <div
                key={item.id}
                className={`segment-card p-3 space-y-2.5 transition ${
                  item.selected ? 'border-cobalt' : 'opacity-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => toggleItem(idx)}
                    className="flex items-center gap-2.5 text-left min-w-0"
                  >
                    <FoodBadge art={item.art} sizeClass="w-10 h-10" iconSize="text-xl" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-obsidian truncate">{item.name}</div>
                      <div className="flex items-center gap-1.5 mt-1 text-[10px] font-mono">
                        <span className="px-1.5 py-0.5 rounded bg-cobalt-tint text-cobalt font-bold">
                          {item.confidence}%
                        </span>
                        <span className="text-obsidian font-bold">{itemKcal} kcal</span>
                        <span className="text-cobalt font-semibold">P {itemP}g</span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 bg-frost border border-slate-200 rounded-xl p-1 shrink-0">
                    <button
                      onClick={() => adjustGrams(idx, -10)}
                      className="w-6 h-6 rounded-lg bg-white hover:bg-slate-200 text-obsidian font-mono text-xs font-extrabold shadow-2xs"
                    >
                      -
                    </button>
                    <span className="text-[11px] font-mono font-bold w-9 text-center text-obsidian">
                      {item.grams}g
                    </span>
                    <button
                      onClick={() => adjustGrams(idx, 10)}
                      className="w-6 h-6 rounded-lg bg-white hover:bg-slate-200 text-obsidian font-mono text-xs font-extrabold shadow-2xs"
                    >
                      +
                    </button>
                  </div>
                </div>

                <input
                  type="range"
                  min={20}
                  max={400}
                  step={5}
                  value={item.grams}
                  onChange={e => setGramsExact(idx, parseInt(e.target.value, 10))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-cobalt"
                />
              </div>
            );
          })}
        </div>

        <button
          disabled={selectedItems.length === 0}
          onClick={() => onLogVisionMeal(selectedItems)}
          className="w-full py-3.5 rounded-2xl bg-cobalt disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-cobalt-deep transition shadow-md"
        >
          <span>
            Log {selectedItems.length} Detected Items ({totalAiKcal} kcal)
          </span>
          <ArrowRight className="w-4 h-4 stroke-[2.4]" />
        </button>
      </div>
    </div>
  );
}
