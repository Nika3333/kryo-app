import { Camera, CameraOff, Check, ChevronLeft, ScanBarcode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { kryoApi } from '../api/client';
import type { BarcodeProduct, ScreenId } from '../types';
import { FoodBadge } from './FoodBadge';

interface BarcodeScreenProps {
  onNavigate: (screen: ScreenId) => void;
  onLogBarcode: (product: BarcodeProduct, multiplier: number) => Promise<void>;
}

const SAMPLE_UPCS = [
  { upc: '085004192841', label: 'Nordic Skyr' },
  { upc: '012000161155', label: 'KRYO Whey' },
  { upc: '041303001233', label: 'Protein Oats' },
  { upc: '038000138416', label: 'Matcha Bar' }
];

const MULTIPLIERS = [0.5, 1, 1.5, 2];

export function BarcodeScreen({ onNavigate, onLogBarcode }: BarcodeScreenProps) {
  const [upcInput, setUpcInput] = useState('085004192841');
  const [product, setProduct] = useState<BarcodeProduct | null>(null);
  const [multiplier, setMultiplier] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (scanTimerRef.current) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  async function toggleCamera() {
    if (cameraActive) {
      stopCamera();
      return;
    }
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera not available in this browser. Enter a UPC manually below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });

      const Detector = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }).BarcodeDetector;

      if (Detector) {
        const detector = new Detector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
        scanTimerRef.current = window.setInterval(async () => {
          if (!videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes[0]?.rawValue;
            if (raw) {
              stopCamera();
              setUpcInput(raw);
              lookupUpc(raw);
            }
          } catch {
            // Keep scanning frame
          }
        }, 450);
      } else {
        setError('Live barcode detection is unavailable on this browser—enter the UPC printed under the barcode.');
      }
    } catch {
      setError('Camera permission denied. Enter the UPC manually below.');
    }
  }

  async function lookupUpc(code: string) {
    const trimmed = code.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await kryoApi.getBarcodeProduct(trimmed);
      setProduct(res);
      setMultiplier(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Barcode lookup failed');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    lookupUpc('085004192841');
  }, []);

  const totalMacroGrams = product ? Math.max(1, product.p + product.c + product.f) : 1;
  const pPct = product ? Math.round((product.p / totalMacroGrams) * 100) : 0;
  const cPct = product ? Math.round((product.c / totalMacroGrams) * 100) : 0;
  const fPct = product ? Math.max(0, 100 - pPct - cPct) : 0;

  return (
    <div className="flex flex-col min-h-full bg-frost">
      {/* ZONE A: HIGH-CONTRAST LASER RETICLE + PRODUCT MOCKUP */}
      <div className="relative h-56 bg-obsidian overflow-hidden shrink-0 flex flex-col items-center justify-center px-4">
        <div className="absolute top-3 left-4 right-4 flex items-center justify-between z-10">
          <button
            onClick={() => onNavigate('add-meal')}
            className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
          </button>
          <div className="px-3 py-1 rounded-full bg-obsidian/90 border border-cobalt-ice/40 text-cobalt-ice text-[10px] font-mono font-bold flex items-center gap-1.5">
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>{loading ? 'SCANNING UPC...' : 'BARCODE LASER · LOCKED'}</span>
          </div>
          <button
            onClick={toggleCamera}
            title={cameraActive ? 'Stop camera' : 'Scan with camera'}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition ${
              cameraActive ? 'bg-cobalt text-white' : 'bg-white/15 text-white'
            }`}
          >
            {cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
          </button>
        </div>

        {/* Laser Frame */}
        <div className="relative w-56 h-32 rounded-2xl border-2 border-cobalt-ice/60 bg-obsidian-slate/70 flex flex-col items-center justify-center mt-5 overflow-hidden">
          {cameraActive ? (
            <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
          ) : (
            <>
              <i className={`ph-duotone ${product?.art || 'ph-package'} text-4xl text-white mb-1`} />
              <span className="font-mono text-[11px] tracking-widest text-cobalt-ice font-bold">
                {product?.upc || upcInput}
              </span>
            </>
          )}
          <div className="laser-line absolute left-2 right-2 h-0.5 bg-cobalt-ice shadow-[0_0_12px_#00C2FF]" />
        </div>

        {/* Quick Sample UPCs */}
        <div className="flex gap-1.5 mt-3 overflow-x-auto max-w-full pb-1">
          {SAMPLE_UPCS.map(s => (
            <button
              key={s.upc}
              onClick={() => {
                setUpcInput(s.upc);
                lookupUpc(s.upc);
              }}
              className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold whitespace-nowrap transition ${
                product?.upc === s.upc
                  ? 'bg-cobalt text-white'
                  : 'bg-white/10 text-slate-300 hover:bg-white/20'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* ZONE B & C: UPC INPUT, PRODUCT CARD & SERVING MULTIPLIER */}
      <div className="flex-1 p-4 space-y-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={upcInput}
            onChange={e => setUpcInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && lookupUpc(upcInput)}
            placeholder="Enter UPC barcode..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border-[1.5px] border-slate-200 font-mono text-xs font-semibold text-obsidian focus:outline-none focus:border-cobalt"
          />
          <button
            onClick={() => lookupUpc(upcInput)}
            className="px-4 py-2.5 rounded-xl bg-obsidian text-white text-xs font-bold hover:bg-obsidian-slate transition"
          >
            Scan
          </button>
        </div>

        {error && (
          <div className="segment-card p-3 border-cobalt/40 bg-cobalt-soft text-xs font-semibold text-obsidian">
            {error}
          </div>
        )}

        {product && (
          <>
            <div className="segment-card p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <FoodBadge art={product.art} sizeClass="w-12 h-12" iconSize="text-2xl" />
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cobalt">
                      {product.brand}
                    </span>
                    <h3 className="text-sm font-extrabold text-obsidian leading-snug">
                      {product.name}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Serving: {product.servingSize}
                    </p>
                  </div>
                </div>
                <span className="w-8 h-8 rounded-xl bg-cobalt-tint border border-cobalt/20 text-cobalt font-mono font-extrabold text-sm flex items-center justify-center shrink-0">
                  {product.nutriGrade}
                </span>
              </div>

              {/* Macro Ratio Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[10px] font-mono text-slate-500">
                  <span>MACRO DENSITY RATIO</span>
                  <span className="font-bold text-obsidian">
                    P {pPct}% · C {cPct}% · F {fPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-frost overflow-hidden flex">
                  <div className="bg-cobalt h-full" style={{ width: `${pPct}%` }} />
                  <div className="bg-cobalt-ice h-full" style={{ width: `${cPct}%` }} />
                  <div className="bg-obsidian h-full" style={{ width: `${fPct}%` }} />
                </div>
              </div>

              {/* Scaled Macro Tiles */}
              <div className="grid grid-cols-4 gap-2 text-center font-mono">
                <div className="p-2 rounded-xl bg-frost border border-slate-200">
                  <div className="text-[9px] text-slate-400">KCAL</div>
                  <div className="text-sm font-extrabold text-obsidian">
                    {Math.round(product.kcal * multiplier)}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-cobalt-soft border border-cobalt/20">
                  <div className="text-[9px] text-cobalt font-bold">PROT</div>
                  <div className="text-sm font-extrabold text-cobalt">
                    {(product.p * multiplier).toFixed(1)}g
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-frost border border-slate-200">
                  <div className="text-[9px] text-slate-400">CARB</div>
                  <div className="text-sm font-extrabold text-obsidian">
                    {(product.c * multiplier).toFixed(1)}g
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-frost border border-slate-200">
                  <div className="text-[9px] text-slate-400">FAT</div>
                  <div className="text-sm font-extrabold text-obsidian">
                    {(product.f * multiplier).toFixed(1)}g
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 pt-1 border-t border-slate-100">
                <span>Sugar: {Math.round(product.sugar * multiplier)}g</span>
                <span>Fiber: {Math.round(product.fiber * multiplier)}g</span>
                <span>Sodium: {Math.round(product.sodium * multiplier)}mg</span>
              </div>
            </div>

            {/* Serving Multiplier */}
            <div className="segment-card p-3 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-obsidian">Servings</span>
              <div className="flex gap-1.5">
                {MULTIPLIERS.map(m => (
                  <button
                    key={m}
                    onClick={() => setMultiplier(m)}
                    className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition ${
                      multiplier === m
                        ? 'bg-obsidian text-white'
                        : 'bg-frost text-slate-600 hover:text-obsidian'
                    }`}
                  >
                    {m}x
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => onLogBarcode(product, multiplier)}
              className="w-full py-3.5 rounded-2xl bg-cobalt text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-cobalt-deep transition shadow-md"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>
                Log {multiplier}x Serving ({Math.round(product.kcal * multiplier)} kcal)
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
