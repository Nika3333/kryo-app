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
      {/* Soft Cobalt Plate Preview */}
      <div className="relative h-64 bg-gradient-to-br from-[#1E3A8A] via-[#2563EB] to-[#0EA5E9] overflow-hidden shrink-0 flex flex-col items-center justify-center rounded-b-[32px] shadow-md">
        {previewUrl && (
          <img
            src={previewUrl}
            alt="Uploaded meal preview"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}

        <div className="absolute top-3 left-4 right-4 flex items-center justify-between z-10">
          <button
            onClick={() => onNavigate('add-meal')}
            className="w-9 h-9 rounded-full bg-white/20 text-white flex items-center justify-center backdrop-blur-md active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
          </button>
          <div className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-bold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            {analyzing ? 'Analyzing...' : `${items.length} Items Found`}
          </div>
          <button
            onClick={() => fileRef.current?.click()}
            title="Upload meal photo"
            className="w-9 h-9 rounded-full bg-white text-cobalt flex items-center justify-center shadow active:scale-95 transition"
          >
            <Camera className="w-4 h-4 stroke-[2.2]" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoSelect}
            className="hidden"
          />
        </div>

        {/* Plate Circle with Floating Pills (inspired by reference 2) */}
        <div className="relative w-44 h-44 rounded-full bg-white/15 backdrop-blur-sm border border-white/30 flex items-center justify-center mt-4">
          <div className="w-32 h-32 rounded-full border border-white/20" />

          {items[0] && (
            <div className="ai-box-lock absolute -left-8 top-4 px-2.5 py-1.5 rounded-2xl bg-white shadow-lg flex items-center gap-1.5">
              <i className={`ph-duotone ${items[0].art} text-xl text-sky-600`} />
              <span className="text-[11px] font-bold text-obsidian whitespace-nowrap">
                {items[0].name.split(',')[0].split(' ').slice(-1)[0]}
              </span>
            </div>
          )}

          {items[1] && (
            <div className="ai-box-lock absolute -right-8 top-8 px-2.5 py-1.5 rounded-2xl bg-white shadow-lg flex items-center gap-1.5">
              <i className={`ph-duotone ${items[1].art} text-xl text-emerald-600`} />
              <span className="text-[11px] font-bold text-obsidian whitespace-nowrap">
                {items[1].name.split(' ')[0]}
              </span>
            </div>
          )}

          {items[2] && (
            <div className="ai-box-lock absolute -bottom-1 px-2.5 py-1.5 rounded-2xl bg-white shadow-lg flex items-center gap-1.5">
              <i className={`ph-duotone ${items[2].art} text-xl text-amber-500`} />
              <span className="text-[11px] font-bold text-obsidian whitespace-nowrap">
                {items[2].name.split(' ').slice(-1)[0]}
              </span>
            </div>
          )}
        </div>

        {/* Preset Switcher */}
        <div className="absolute bottom-3 left-3 right-3 flex justify-center gap-1.5 z-10">
          {PLATE_PRESETS.map(p => (
            <button
              key={p.key}
              onClick={() => {
                setPreviewUrl(null);
                setActivePreset(p.key);
                runVisionAnalysis({ preset: p.key });
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                activePreset === p.key && !previewUrl
                  ? 'bg-white text-cobalt shadow-xs'
                  : 'bg-white/20 text-white hover:bg-white/30'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ingredient Cards */}
      <div className="flex-1 p-4 space-y-3 ios-fade-up">
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="text-base font-extrabold text-obsidian">Detected Items</h2>
            <p className="text-xs text-slate-500">Adjust grams before logging</p>
          </div>
          <div className="px-3.5 py-1.5 rounded-full bg-white shadow-xs text-obsidian font-extrabold text-sm tabular-nums">
            {totalAiKcal} <span className="text-xs font-medium text-slate-400">kcal</span>
          </div>
        </div>

        <div className="space-y-2.5">
          {items.map((item, idx) => {
            const itemKcal = Math.round((item.grams / 100) * item.kcalPer100);
            const itemP = ((item.grams / 100) * item.pPer100).toFixed(1);
            return (
              <div
                key={item.id}
                className={`segment-card p-3.5 space-y-2.5 transition ${
                  item.selected ? 'ring-2 ring-cobalt/25' : 'opacity-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => toggleItem(idx)}
                    className="flex items-center gap-3 text-left min-w-0"
                  >
                    <FoodBadge art={item.art} sizeClass="w-10 h-10" iconSize="text-xl" />
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-obsidian truncate">
                        {item.name}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 text-[11px] tabular-nums">
                        <span className="font-bold text-obsidian">{itemKcal} kcal</span>
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-600 font-semibold text-[10px] leading-none">
                          {itemP}g protein
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 bg-frost rounded-full p-1 shrink-0">
                    <button
                      onClick={() => adjustGrams(idx, -10)}
                      className="w-6 h-6 rounded-full bg-white text-obsidian text-xs font-extrabold shadow-xs"
                    >
                      −
                    </button>
                    <span className="text-xs font-bold w-10 text-center text-obsidian tabular-nums">
                      {item.grams}g
                    </span>
                    <button
                      onClick={() => adjustGrams(idx, 10)}
                      className="w-6 h-6 rounded-full bg-white text-obsidian text-xs font-extrabold shadow-xs"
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
          className="w-full py-3.5 rounded-full bg-cobalt disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-cobalt-deep active:scale-95 transition shadow-md"
        >
          <span>
            Log {selectedItems.length} Items ({totalAiKcal} kcal)
          </span>
          <ArrowRight className="w-4 h-4 stroke-[2.4]" />
        </button>
      </div>
    </div>
  );
}
