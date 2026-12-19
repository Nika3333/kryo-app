import {
  Camera,
  Check,
  Image as ImageIcon,
  RotateCcw,
  ScanBarcode,
  Sparkles,
  UtensilsCrossed,
  X,
  Zap,
  ZapOff
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { kryoApi } from '../api/client';
import type { ScreenId, VisionDetectedItem } from '../types';
import { FoodBadge } from './FoodBadge';

interface AIPhotoScreenProps {
  onNavigate: (screen: ScreenId) => void;
  onLogVisionMeal: (items: VisionDetectedItem[]) => Promise<void>;
}

export function AIPhotoScreen({ onNavigate, onLogVisionMeal }: AIPhotoScreenProps) {
  const [items, setItems] = useState<VisionDetectedItem[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [logging, setLogging] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setCameraReady(false);
    setTorchOn(false);
    setHasTorch(false);
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      streamRef.current = stream;
      setCameraActive(true);
      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
      if (caps?.torch) setHasTorch(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current
            .play()
            .then(() => setCameraReady(true))
            .catch(() => setCameraReady(true));
        }
      });
    } catch {
      setCameraActive(false);
      setCameraReady(false);
    }
  }, []);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !hasTorch) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet]
      });
      setTorchOn(next);
    } catch {
      // torch unsupported on device
    }
  }

  async function runVisionAnalysis(opts: { filename?: string; imageBase64?: string }) {
    setAnalyzing(true);
    setError(null);
    try {
      const res = await kryoApi.analyzeMealVision(opts);
      setItems(res.items || []);
      if (!res.items || res.items.length === 0) {
        setError('Could not detect any foods. Try a clearer photo.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed. Try again.');
    } finally {
      setAnalyzing(false);
    }
  }

  const handleCapture = () => {
    if (!videoRef.current || !cameraActive) {
      fileRef.current?.click();
      return;
    }
    const video = videoRef.current;
    const w = video.videoWidth || 720;
    const h = video.videoHeight || 960;
    const canvas = canvasRef.current || document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopCamera();
    setPreviewUrl(dataUrl);
    runVisionAnalysis({ filename: `scan-${Date.now()}.jpg`, imageBase64: dataUrl });
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      stopCamera();
      setPreviewUrl(dataUrl);
      runVisionAnalysis({ filename: file.name, imageBase64: dataUrl });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRetake = () => {
    setPreviewUrl(null);
    setItems([]);
    setError(null);
    setAnalyzing(false);
    startCamera();
  };

  const selectedItems = items.filter(i => i.selected);
  const totalKcal = selectedItems.reduce(
    (sum, i) => sum + Math.round((i.grams / 100) * i.kcalPer100),
    0
  );
  const totalP = Math.round(selectedItems.reduce((sum, i) => sum + (i.grams / 100) * i.pPer100, 0) * 10) / 10;
  const totalC = Math.round(selectedItems.reduce((sum, i) => sum + (i.grams / 100) * i.cPer100, 0) * 10) / 10;
  const totalF = Math.round(selectedItems.reduce((sum, i) => sum + (i.grams / 100) * i.fPer100, 0) * 10) / 10;

  const macroSum = Math.max(1, totalP + totalC + totalF);
  const pPct = Math.round((totalP / macroSum) * 100);
  const cPct = Math.round((totalC / macroSum) * 100);
  const fPct = Math.max(0, 100 - pPct - cPct);

  const toggleItem = (idx: number) => {
    setItems(prev => prev.map((it, i) => (i === idx ? { ...it, selected: !it.selected } : it)));
  };

  const adjustGrams = (idx: number, delta: number) => {
    setItems(prev =>
      prev.map((it, i) => (i === idx ? { ...it, grams: Math.max(10, it.grams + delta) } : it))
    );
  };

  async function handleLog() {
    if (selectedItems.length === 0 || logging) return;
    setLogging(true);
    try {
      await onLogVisionMeal(selectedItems);
    } finally {
      setLogging(false);
    }
  }

  return (
    <div className="relative h-full min-h-[100dvh] md:min-h-[820px] bg-[#0B0F17] text-white flex flex-col overflow-hidden select-none">
      <canvas ref={canvasRef} className="hidden" />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoSelect}
        className="hidden"
      />

      {/* Live Camera / Captured Image Backdrop */}
      <div className="relative flex-1 overflow-hidden">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Captured meal"
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : cameraActive ? (
          <video
            ref={videoRef}
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-b from-[#111827] via-[#0B0F17] to-[#06090F] flex flex-col items-center justify-center px-8 text-center">
            <div className="w-16 h-16 rounded-3xl bg-white/10 border border-white/15 flex items-center justify-center mb-4">
              <Camera className="w-7 h-7 text-white/75 stroke-[1.8]" />
            </div>
            <p className="text-sm font-bold text-white/90">Ready to scan your meal</p>
            <p className="text-xs text-white/50 mt-1 max-w-[240px] leading-relaxed">
              Allow camera access or pick a photo from your library to estimate calories & macros.
            </p>
          </div>
        )}

        {/* Subtle Dark Vignette */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: previewUrl
              ? 'linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, transparent 28%, rgba(0,0,0,0.35) 100%)'
              : 'linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, transparent 25%, transparent 62%, rgba(0,0,0,0.72) 100%)'
          }}
        />

        {/* Top Floating Controls */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-20">
          <button
            onClick={() => {
              stopCamera();
              onNavigate('add-meal');
            }}
            aria-label="Close scanner"
            className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition"
          >
            <X className="w-4.5 h-4.5 stroke-[2.4]" />
          </button>

          <div className="px-3.5 py-1.5 rounded-full bg-black/40 backdrop-blur-md border border-white/15 text-[11.5px] font-bold tracking-wide text-white/95">
            {analyzing ? 'Scanning Meal...' : previewUrl ? 'Scan Result' : 'Photo Scan'}
          </div>

          {previewUrl ? (
            <button
              onClick={handleRetake}
              aria-label="Retake photo"
              className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition"
            >
              <RotateCcw className="w-4 h-4 stroke-[2.2]" />
            </button>
          ) : (
            <button
              onClick={toggleTorch}
              disabled={!hasTorch}
              aria-label="Toggle flash"
              className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center transition active:scale-95 ${
                torchOn
                  ? 'bg-amber-400 border-amber-300 text-black'
                  : 'bg-black/40 border-white/15 text-white disabled:opacity-40'
              }`}
            >
              {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Center Rounded Viewfinder Brackets */}
        {!previewUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-28">
            <div className="relative w-64 h-64">
              {/* 4 Corner Brackets */}
              <div className="absolute top-0 left-0 w-10 h-10 border-t-[3px] border-l-[3px] border-white/90 rounded-tl-3xl" />
              <div className="absolute top-0 right-0 w-10 h-10 border-t-[3px] border-r-[3px] border-white/90 rounded-tr-3xl" />
              <div className="absolute bottom-0 left-0 w-10 h-10 border-b-[3px] border-l-[3px] border-white/90 rounded-bl-3xl" />
              <div className="absolute bottom-0 right-0 w-10 h-10 border-b-[3px] border-r-[3px] border-white/90 rounded-br-3xl" />

              {cameraReady && (
                <div className="scanner-sweep absolute left-4 right-4 h-[2px] bg-gradient-to-r from-transparent via-white to-transparent shadow-[0_0_16px_rgba(255,255,255,0.85)]" />
              )}
            </div>
            <p className="mt-5 text-[12px] font-semibold text-white/80 drop-shadow">
              Point your camera at any meal
            </p>
          </div>
        )}

        {/* Analyzing Overlay */}
        {analyzing && previewUrl && (
          <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px] flex flex-col items-center justify-center z-10 pointer-events-none">
            <div className="relative w-56 h-56 mb-4">
              <div className="absolute top-0 left-0 w-9 h-9 border-t-[3px] border-l-[3px] border-lime-400 rounded-tl-3xl" />
              <div className="absolute top-0 right-0 w-9 h-9 border-t-[3px] border-r-[3px] border-lime-400 rounded-tr-3xl" />
              <div className="absolute bottom-0 left-0 w-9 h-9 border-b-[3px] border-l-[3px] border-lime-400 rounded-bl-3xl" />
              <div className="absolute bottom-0 right-0 w-9 h-9 border-b-[3px] border-r-[3px] border-lime-400 rounded-br-3xl" />
              <div className="scanner-sweep absolute left-3 right-3 h-[2px] bg-gradient-to-r from-transparent via-lime-400 to-transparent shadow-[0_0_18px_#84CC16]" />
            </div>
            <div className="px-4 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-xs font-bold text-white flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-lime-400 animate-pulse" />
              Identifying ingredients...
            </div>
          </div>
        )}
      </div>

      {/* Bottom Camera Controls (when no photo captured yet) */}
      {!previewUrl && (
        <div className="relative z-20 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/90 via-black/75 to-transparent space-y-4">
          {/* Quick Mode Switcher Pill */}
          <div className="flex items-center justify-center gap-1.5 bg-white/10 backdrop-blur-xl border border-white/15 rounded-full p-1 max-w-[340px] mx-auto">
            <button
              onClick={() => {}}
              className="flex-1 py-1.5 px-2.5 rounded-full bg-white text-black text-[11px] font-bold flex items-center justify-center gap-1"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Photo</span>
            </button>
            <button
              onClick={() => {
                stopCamera();
                onNavigate('barcode');
              }}
              className="flex-1 py-1.5 px-2.5 rounded-full text-white/75 text-[11px] font-semibold flex items-center justify-center gap-1 hover:text-white transition"
            >
              <ScanBarcode className="w-3.5 h-3.5" />
              <span>Barcode</span>
            </button>
            <button
              onClick={() => {
                stopCamera();
                onNavigate('quick-add');
              }}
              className="flex-1 py-1.5 px-2.5 rounded-full text-white/75 text-[11px] font-semibold flex items-center justify-center gap-1 hover:text-white transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI</span>
            </button>
            <button
              onClick={() => {
                stopCamera();
                onNavigate('custom-meal');
              }}
              className="flex-1 py-1.5 px-2.5 rounded-full text-white/75 text-[11px] font-semibold flex items-center justify-center gap-1 hover:text-white transition"
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span>Custom</span>
            </button>
          </div>

          {/* Shutter Row */}
          <div className="flex items-center justify-around max-w-[320px] mx-auto">
            <button
              onClick={() => fileRef.current?.click()}
              aria-label="Choose from gallery"
              className="w-12 h-12 rounded-full bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center text-white active:scale-95 transition"
            >
              <ImageIcon className="w-5 h-5 stroke-[2]" />
            </button>

            <button
              onClick={handleCapture}
              aria-label="Capture meal photo"
              className="w-[74px] h-[74px] rounded-full border-[4px] border-white/90 p-1 flex items-center justify-center active:scale-90 transition-transform"
            >
              <span className="keep-white w-full h-full rounded-full bg-white block shadow-lg" />
            </button>

            <button
              onClick={() => onNavigate('search')}
              aria-label="Search food instead"
              className="w-12 h-12 rounded-full bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center text-white text-[11px] font-bold active:scale-95 transition"
            >
              <i className="ph-duotone ph-magnifying-glass text-lg" />
            </button>
          </div>
        </div>
      )}

      {/* Result Sheet (only after capture / upload) */}
      {previewUrl && !analyzing && (
        <div className="sheet-slide-up relative z-20 bg-white text-obsidian rounded-t-[32px] px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[62%] overflow-y-auto phone-scroll shadow-2xl space-y-3.5 -mt-6">
          <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto" />

          {error && (
            <div className="p-3 rounded-2xl bg-amber-50 text-amber-800 text-xs font-semibold flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                onClick={handleRetake}
                className="px-3 py-1 rounded-full bg-white text-obsidian text-[11px] font-bold shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {items.length > 0 && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[19px] font-extrabold tracking-tight text-obsidian leading-tight">
                    {selectedItems.length} item{selectedItems.length === 1 ? '' : 's'} detected
                  </h3>
                  <p className="text-[11.5px] text-slate-500 mt-0.5">
                    Tap an item to include or adjust portion size
                  </p>
                </div>
                <div className="px-3 py-1.5 rounded-2xl bg-orange-50 text-orange-700 font-extrabold text-sm tabular-nums shrink-0 flex items-center gap-1">
                  <i className="ph-duotone ph-fire text-base text-orange-500" />
                  {totalKcal}
                </div>
              </div>

              {/* Compact Macro Bars */}
              <div className="grid grid-cols-3 gap-2 tabular-nums">
                <div className="p-2.5 rounded-2xl bg-emerald-50 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-emerald-600">
                    <span>Protein</span>
                    <span>{pPct}%</span>
                  </div>
                  <div className="text-[13px] font-extrabold text-emerald-700">{totalP}g</div>
                </div>
                <div className="p-2.5 rounded-2xl bg-yellow-50 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-yellow-600">
                    <span>Carbs</span>
                    <span>{cPct}%</span>
                  </div>
                  <div className="text-[13px] font-extrabold text-yellow-700">{totalC}g</div>
                </div>
                <div className="p-2.5 rounded-2xl bg-orange-50 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-orange-600">
                    <span>Fat</span>
                    <span>{fPct}%</span>
                  </div>
                  <div className="text-[13px] font-extrabold text-orange-700">{totalF}g</div>
                </div>
              </div>

              {/* Detected Ingredients */}
              <div className="space-y-2">
                {items.map((item, idx) => {
                  const itemKcal = Math.round((item.grams / 100) * item.kcalPer100);
                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-2xl bg-frost border transition ${
                        item.selected
                          ? 'border-cobalt/25 opacity-100'
                          : 'border-transparent opacity-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={() => toggleItem(idx)}
                          className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                        >
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition ${
                              item.selected
                                ? 'bg-cobalt text-white'
                                : 'border border-slate-300 bg-white'
                            }`}
                          >
                            {item.selected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <FoodBadge art={item.art} sizeClass="w-9 h-9" iconSize="text-lg" />
                          <div className="min-w-0">
                            <div className="text-[13px] font-bold text-obsidian truncate">
                              {item.name}
                            </div>
                            <div className="text-[10.5px] font-semibold text-slate-500 tabular-nums">
                              {itemKcal} kcal
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 bg-white rounded-full p-0.5 shadow-xs shrink-0">
                          <button
                            onClick={() => adjustGrams(idx, -10)}
                            className="w-6 h-6 rounded-full text-obsidian text-xs font-extrabold"
                          >
                            −
                          </button>
                          <span className="text-[11px] font-bold w-9 text-center text-obsidian tabular-nums">
                            {item.grams}g
                          </span>
                          <button
                            onClick={() => adjustGrams(idx, 10)}
                            className="w-6 h-6 rounded-full text-obsidian text-xs font-extrabold"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={handleRetake}
                  className="px-4 py-3.5 rounded-full bg-frost text-obsidian text-xs font-bold active:scale-95 transition shrink-0"
                >
                  Retake
                </button>
                <button
                  disabled={selectedItems.length === 0 || logging}
                  onClick={handleLog}
                  className="flex-1 py-3.5 rounded-full bg-cobalt disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition"
                >
                  <Check className="w-4 h-4 stroke-[2.6]" />
                  <span>{logging ? 'Logging...' : `Log Meal (${totalKcal} kcal)`}</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
