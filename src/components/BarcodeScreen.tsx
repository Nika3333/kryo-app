import {
  Camera,
  Check,
  Keyboard,
  RotateCcw,
  ScanBarcode,
  Search,
  Sparkles,
  UtensilsCrossed,
  X,
  Zap,
  ZapOff
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { kryoApi } from '../api/client';
import type { BarcodeProduct, ScreenId } from '../types';
import { FoodBadge } from './FoodBadge';

interface BarcodeScreenProps {
  onNavigate: (screen: ScreenId) => void;
  onLogBarcode: (product: BarcodeProduct, multiplier: number) => Promise<void>;
}

const MULTIPLIERS = [0.5, 1, 1.5, 2];
const NUTRI_GRADES = ['A', 'B', 'C', 'D', 'E'] as const;
const GRADE_COLORS: Record<string, string> = {
  A: 'bg-emerald-600 text-white',
  B: 'bg-lime-500 text-white',
  C: 'bg-amber-400 text-slate-900',
  D: 'bg-orange-500 text-white',
  E: 'bg-rose-600 text-white'
};

export function BarcodeScreen({ onNavigate, onLogBarcode }: BarcodeScreenProps) {
  const [upcInput, setUpcInput] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [product, setProduct] = useState<BarcodeProduct | null>(null);
  const [multiplier, setMultiplier] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [detectorSupported, setDetectorSupported] = useState(true);
  const [logging, setLogging] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setCameraReady(false);
    setTorchOn(false);
    setHasTorch(false);
  }, []);

  const lookupUpc = useCallback(
    async (code: string) => {
      const trimmed = code.trim();
      if (!trimmed) return;
      setLoading(true);
      setError(null);
      try {
        const res = await kryoApi.getBarcodeProduct(trimmed);
        stopCamera();
        setProduct(res);
        setMultiplier(1);
        setShowManual(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Product not found for that barcode');
      } finally {
        setLoading(false);
      }
    },
    [stopCamera]
  );

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraActive(false);
      setShowManual(true);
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

      const Detector = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }).BarcodeDetector;

      if (Detector) {
        setDetectorSupported(true);
        const detector = new Detector({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']
        });
        scanTimerRef.current = window.setInterval(async () => {
          if (!videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes[0]?.rawValue;
            if (raw) {
              setUpcInput(raw);
              lookupUpc(raw);
            }
          } catch {
            // Keep scanning
          }
        }, 420);
      } else {
        setDetectorSupported(false);
      }
    } catch {
      setCameraActive(false);
      setCameraReady(false);
      setShowManual(true);
    }
  }, [lookupUpc]);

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
      // ignore
    }
  }

  const handleScanAgain = () => {
    setProduct(null);
    setUpcInput('');
    setError(null);
    setMultiplier(1);
    startCamera();
  };

  async function handleLog() {
    if (!product || logging) return;
    setLogging(true);
    try {
      await onLogBarcode(product, multiplier);
    } finally {
      setLogging(false);
    }
  }

  const totalMacroGrams = product ? Math.max(1, product.p + product.c + product.f) : 1;
  const pPct = product ? Math.round((product.p / totalMacroGrams) * 100) : 0;
  const cPct = product ? Math.round((product.c / totalMacroGrams) * 100) : 0;
  const fPct = product ? Math.max(0, 100 - pPct - cPct) : 0;

  return (
    <div className="relative h-full min-h-[100dvh] md:min-h-[820px] bg-[#0B0F17] text-white flex flex-col overflow-hidden select-none">
      {/* Viewfinder Area */}
      <div className="relative flex-1 overflow-hidden">
        {cameraActive && !product ? (
          <video
            ref={videoRef}
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-b from-[#111827] via-[#0B0F17] to-[#06090F] flex flex-col items-center justify-center px-8 text-center">
            {!product && (
              <>
                <div className="w-16 h-16 rounded-3xl bg-white/10 border border-white/15 flex items-center justify-center mb-4">
                  <ScanBarcode className="w-7 h-7 text-white/75 stroke-[1.8]" />
                </div>
                <p className="text-sm font-bold text-white/90">Scan a product barcode</p>
                <p className="text-xs text-white/50 mt-1 max-w-[240px] leading-relaxed">
                  Align the barcode inside the frame or enter the UPC number manually below.
                </p>
              </>
            )}
          </div>
        )}

        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to bottom, rgba(0,0,0,0.58) 0%, transparent 28%, transparent 62%, rgba(0,0,0,0.78) 100%)'
          }}
        />

        {/* Top Floating Controls */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-20">
          <button
            onClick={() => {
              stopCamera();
              onNavigate('add-meal');
            }}
            aria-label="Close barcode scanner"
            className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition"
          >
            <X className="w-4.5 h-4.5 stroke-[2.4]" />
          </button>

          <div className="px-3.5 py-1.5 rounded-full bg-black/40 backdrop-blur-md border border-white/15 text-[11.5px] font-bold tracking-wide text-white/95">
            {loading ? 'Looking up...' : product ? 'Product Details' : 'Barcode Scan'}
          </div>

          {product ? (
            <button
              onClick={handleScanAgain}
              aria-label="Scan another barcode"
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

        {/* Barcode Frame */}
        {!product && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-24">
            <div className="relative w-72 h-40">
              <div className="absolute top-0 left-0 w-9 h-9 border-t-[3px] border-l-[3px] border-lime-400 rounded-tl-2xl" />
              <div className="absolute top-0 right-0 w-9 h-9 border-t-[3px] border-r-[3px] border-lime-400 rounded-tr-2xl" />
              <div className="absolute bottom-0 left-0 w-9 h-9 border-b-[3px] border-l-[3px] border-lime-400 rounded-bl-2xl" />
              <div className="absolute bottom-0 right-0 w-9 h-9 border-b-[3px] border-r-[3px] border-lime-400 rounded-br-2xl" />

              {(cameraReady || loading) && (
                <div className="scanner-sweep absolute left-4 right-4 h-[2px] bg-gradient-to-r from-transparent via-lime-400 to-transparent shadow-[0_0_16px_#84CC16]" />
              )}
            </div>
            <p className="mt-4 text-[12px] font-semibold text-white/80 drop-shadow">
              {!detectorSupported && cameraActive
                ? 'Tap Enter UPC below if auto-scan is unavailable'
                : 'Align the barcode inside the frame'}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Controls (when no product scanned yet) */}
      {!product && (
        <div className="relative z-20 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/95 via-black/80 to-transparent space-y-3">
          {error && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-amber-500/20 border border-amber-400/35 text-amber-200 text-xs font-semibold text-center">
              {error}
            </div>
          )}

          {showManual && (
            <form
              onSubmit={e => {
                e.preventDefault();
                lookupUpc(upcInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                value={upcInput}
                onChange={e => setUpcInput(e.target.value)}
                placeholder="Enter UPC / EAN barcode..."
                className="flex-1 px-4 py-3 rounded-full bg-white/15 border border-white/20 text-xs font-semibold text-white placeholder-white/50 tabular-nums focus:outline-none focus:border-lime-400"
              />
              <button
                type="submit"
                disabled={loading || !upcInput.trim()}
                className="px-5 py-3 rounded-full bg-white text-black text-xs font-extrabold disabled:opacity-50 active:scale-95 transition flex items-center gap-1"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Find</span>
              </button>
            </form>
          )}

          {/* Mode Switcher Pill */}
          <div className="flex items-center justify-center gap-1.5 bg-white/10 backdrop-blur-xl border border-white/15 rounded-full p-1 max-w-[340px] mx-auto">
            <button
              onClick={() => {
                stopCamera();
                onNavigate('ai-photo');
              }}
              className="flex-1 py-1.5 px-2.5 rounded-full text-white/75 text-[11px] font-semibold flex items-center justify-center gap-1 hover:text-white transition"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Photo</span>
            </button>
            <button
              onClick={() => {}}
              className="flex-1 py-1.5 px-2.5 rounded-full bg-white text-black text-[11px] font-bold flex items-center justify-center gap-1"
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

          <button
            onClick={() => setShowManual(v => !v)}
            className="w-full max-w-[260px] mx-auto py-2.5 rounded-full bg-white/15 border border-white/20 text-white text-xs font-bold flex items-center justify-center gap-2 active:scale-95 transition"
          >
            <Keyboard className="w-4 h-4" />
            <span>{showManual ? 'Hide Manual Entry' : 'Enter Barcode Manually'}</span>
          </button>
        </div>
      )}

      {/* Scanned Product Details Sheet */}
      {product && (
        <div className="sheet-slide-up relative z-20 bg-white text-obsidian rounded-t-[32px] px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[75%] overflow-y-auto phone-scroll shadow-2xl space-y-4 -mt-12">
          <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto" />

          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <FoodBadge art={product.art} sizeClass="w-14 h-14" iconSize="text-3xl" />
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-cobalt truncate">{product.brand}</div>
                <h3 className="text-[18px] font-extrabold text-obsidian leading-tight truncate">
                  {product.name}
                </h3>
                <div className="text-[11.5px] text-slate-500 mt-0.5 tabular-nums">
                  {product.servingSize} · {product.upc}
                </div>
              </div>
            </div>
          </div>

          {/* Nutri-Grade Scale A-E (inspired by reference) */}
          <div className="flex items-center gap-1.5">
            {NUTRI_GRADES.map(grade => {
              const active = product.nutriGrade?.toUpperCase() === grade;
              return (
                <div
                  key={grade}
                  className={`flex-1 rounded-xl flex items-center justify-center font-extrabold text-xs transition ${
                    active
                      ? `${GRADE_COLORS[grade]} h-9 ring-2 ring-offset-2 ring-slate-900/15 shadow-sm scale-[1.03]`
                      : 'bg-frost text-slate-400 h-7'
                  }`}
                >
                  {grade}
                </div>
              );
            })}
          </div>

          {/* Nutrition Grid */}
          <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
            <div className="p-2.5 rounded-2xl bg-orange-50">
              <div className="text-[10px] font-semibold text-orange-600 flex items-center justify-center gap-0.5">
                <i className="ph-duotone ph-fire text-xs" />
                <span>kcal</span>
              </div>
              <div className="text-sm font-extrabold text-orange-700 mt-0.5">
                {Math.round(product.kcal * multiplier)}
              </div>
            </div>
            <div className="p-2.5 rounded-2xl bg-emerald-50">
              <div className="text-[10px] font-semibold text-emerald-600">Protein</div>
              <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
                {(product.p * multiplier).toFixed(1)}g
              </div>
            </div>
            <div className="p-2.5 rounded-2xl bg-yellow-50">
              <div className="text-[10px] font-semibold text-yellow-600">Carbs</div>
              <div className="text-sm font-extrabold text-yellow-700 mt-0.5">
                {(product.c * multiplier).toFixed(1)}g
              </div>
            </div>
            <div className="p-2.5 rounded-2xl bg-orange-50">
              <div className="text-[10px] font-semibold text-orange-600">Fat</div>
              <div className="text-sm font-extrabold text-orange-700 mt-0.5">
                {(product.f * multiplier).toFixed(1)}g
              </div>
            </div>
          </div>

          {/* Macro Split Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-slate-500 font-medium tabular-nums">
              <span>Macro Split</span>
              <span className="font-bold text-obsidian">
                P {pPct}% · C {cPct}% · F {fPct}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-frost overflow-hidden flex">
              <div className="bg-emerald-500 h-full" style={{ width: `${pPct}%` }} />
              <div className="bg-yellow-400 h-full" style={{ width: `${cPct}%` }} />
              <div className="bg-orange-500 h-full" style={{ width: `${fPct}%` }} />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums pt-0.5">
              <span>Sugar {Math.round(product.sugar * multiplier)}g</span>
              <span>Fiber {Math.round(product.fiber * multiplier)}g</span>
              <span>Sodium {Math.round(product.sodium * multiplier)}mg</span>
            </div>
          </div>

          {/* Servings Selector */}
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-frost">
            <span className="text-xs font-bold text-obsidian pl-1.5">Servings</span>
            <div className="flex gap-1.5">
              {MULTIPLIERS.map(m => (
                <button
                  key={m}
                  onClick={() => setMultiplier(m)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold tabular-nums transition ${
                    multiplier === m
                      ? 'bg-cobalt text-white shadow-xs'
                      : 'bg-white text-slate-600'
                  }`}
                >
                  {m}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleScanAgain}
              className="px-4 py-3.5 rounded-full bg-frost text-obsidian text-xs font-bold active:scale-95 transition shrink-0"
            >
              Scan Again
            </button>
            <button
              disabled={logging}
              onClick={handleLog}
              className="flex-1 py-3.5 rounded-full bg-cobalt disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition"
            >
              <Check className="w-4 h-4 stroke-[2.6]" />
              <span>
                {logging ? 'Logging...' : `Log ${multiplier}x (${Math.round(product.kcal * multiplier)} kcal)`}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
