import {
  BookmarkPlus,
  Camera,
  Check,
  ChevronLeft,
  Image as ImageIcon,
  Keyboard,
  Pencil,
  RotateCcw,
  ScanBarcode,
  Search,
  Sparkles,
  Trash2,
  X,
  Zap,
  ZapOff
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { kryoApi } from '../api/client';
import type {
  BarcodeProduct,
  ParsedNaturalItem,
  ScreenId,
  VisionDetectedItem
} from '../types';
import { FoodBadge } from './FoodBadge';

export type CaptureMode = 'photo' | 'barcode' | 'ai';

interface MealCaptureScreenProps {
  mode: CaptureMode;
  onModeChange: (mode: CaptureMode) => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenSearch: () => void;
  onLogVisionMeal: (items: VisionDetectedItem[]) => Promise<void>;
  onLogBarcode: (product: BarcodeProduct, multiplier: number) => Promise<void>;
  onLogParsedMeal: (items: ParsedNaturalItem[], label: string, source: string) => Promise<void>;
  onSaveAndLogCustomMeal: (name: string, items: ParsedNaturalItem[]) => Promise<void>;
}

const MULTIPLIERS = [0.5, 1, 1.5, 2, 3];
const NUTRI_GRADES = ['A', 'B', 'C', 'D', 'E'] as const;
const GRADE_COLORS: Record<string, string> = {
  A: 'bg-emerald-600 text-white',
  B: 'bg-lime-500 text-white',
  C: 'bg-amber-400 text-slate-900',
  D: 'bg-orange-500 text-white',
  E: 'bg-rose-600 text-white'
};

const EXAMPLE_PROMPTS = [
  '2 boiled eggs and avocado toast',
  '200g grilled chicken and rice',
  'Greek yogurt with berries & honey',
  'Protein shake with banana'
];

export function MealCaptureScreen({
  mode,
  onModeChange,
  onNavigate,
  onOpenSearch,
  onLogVisionMeal,
  onLogBarcode,
  onLogParsedMeal,
  onSaveAndLogCustomMeal
}: MealCaptureScreenProps) {
  // ===== Shared Camera State =====
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [detectorSupported, setDetectorSupported] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // ===== Photo State =====
  const [visionItems, setVisionItems] = useState<VisionDetectedItem[]>([]);
  const [visionModel, setVisionModel] = useState<string>('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoHint, setPhotoHint] = useState('');
  const [loggingPhoto, setLoggingPhoto] = useState(false);
  const [editingVisionIdx, setEditingVisionIdx] = useState<number | null>(null);
  const [visionEditName, setVisionEditName] = useState('');
  const [visionEditGrams, setVisionEditGrams] = useState('');
  const [recalcLoading, setRecalcLoading] = useState(false);

  // ===== Barcode State =====
  const [upcInput, setUpcInput] = useState('');
  const [showManualUpc, setShowManualUpc] = useState(false);
  const [barcodeProduct, setBarcodeProduct] = useState<BarcodeProduct | null>(null);
  const [multiplier, setMultiplier] = useState(1);
  const [customBarcodeGrams, setCustomBarcodeGrams] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const [lastMissingUpc, setLastMissingUpc] = useState<string | null>(null);
  const [showAddBarcodeForm, setShowAddBarcodeForm] = useState(false);
  const [scanningLabel, setScanningLabel] = useState(false);
  const [savingBarcodeProd, setSavingBarcodeProd] = useState(false);
  const [newProd, setNewProd] = useState({
    brand: '',
    name: '',
    servingGrams: '100',
    kcal: '',
    p: '',
    c: '',
    f: ''
  });
  const labelFileRef = useRef<HTMLInputElement | null>(null);
  const [loggingBarcode, setLoggingBarcode] = useState(false);

  // ===== AI + Custom Meal State =====
  const [aiPrompt, setAiPrompt] = useState('');
  const [parsedItems, setParsedItems] = useState<ParsedNaturalItem[]>([]);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    grams: string;
    kcal: string;
    p: string;
    c: string;
    f: string;
  }>({ name: '', grams: '', kcal: '', p: '', c: '', f: '' });
  const [parsingAi, setParsingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [customMealName, setCustomMealName] = useState('');
  const [showSaveCustom, setShowSaveCustom] = useState(false);
  const [savingAi, setSavingAi] = useState(false);
  const [savedMeals, setSavedMeals] = useState<
    Array<{
      id: string;
      name: string;
      art: string;
      items: ParsedNaturalItem[];
      totalGrams: number;
      totalKcal: number;
    }>
  >([]);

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
      setBarcodeLoading(true);
      setBarcodeError(null);
      setLastMissingUpc(null);
      setShowAddBarcodeForm(false);
      try {
        const res = await kryoApi.getBarcodeProduct(trimmed);
        stopCamera();
        setBarcodeProduct(res);
        setMultiplier(1);
        setShowManualUpc(false);
      } catch (err) {
        setLastMissingUpc(/^\d{6,14}$/.test(trimmed) ? trimmed : null);
        setBarcodeError(err instanceof Error ? err.message : 'Product not found for that barcode');
      } finally {
        setBarcodeLoading(false);
      }
    },
    [stopCamera]
  );

  const startCamera = useCallback(
    async (forMode: 'photo' | 'barcode') => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraActive(false);
        if (forMode === 'barcode') setShowManualUpc(true);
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

        if (forMode === 'barcode') {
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
        }
      } catch {
        setCameraActive(false);
        setCameraReady(false);
        if (forMode === 'barcode') setShowManualUpc(true);
      }
    },
    [lookupUpc]
  );

  // Sync camera cleanly with active mode
  useEffect(() => {
    stopCamera();
    if (mode === 'photo' && !previewUrl && document.visibilityState === 'visible') {
      startCamera('photo');
    } else if (mode === 'barcode' && !barcodeProduct && document.visibilityState === 'visible') {
      startCamera('barcode');
    }
    return () => stopCamera();
  }, [mode, previewUrl, barcodeProduct, startCamera, stopCamera]);

  // Privacy guard: immediately kill camera stream when app is minimized, locked, or closed
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden || document.visibilityState !== 'visible') {
        stopCamera();
      } else if (mode === 'photo' && !previewUrl) {
        startCamera('photo');
      } else if (mode === 'barcode' && !barcodeProduct) {
        startCamera('barcode');
      }
    };
    const handleShutdown = () => {
      stopCamera();
      setPreviewUrl(null);
      setVisionItems([]);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleShutdown);
    window.addEventListener('beforeunload', handleShutdown);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleShutdown);
      window.removeEventListener('beforeunload', handleShutdown);
    };
  }, [mode, previewUrl, barcodeProduct, startCamera, stopCamera]);

  // Clear temporary photo data from memory whenever leaving Photo mode
  useEffect(() => {
    if (mode !== 'photo') {
      setPreviewUrl(null);
      setVisionItems([]);
      setPhotoError(null);
    }
  }, [mode]);

  // Load saved custom meals when entering AI mode
  useEffect(() => {
    if (mode !== 'ai') return;
    kryoApi
      .getCustomMeals()
      .then(res => setSavedMeals(res.items || []))
      .catch(() => {});
  }, [mode]);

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
      // unsupported
    }
  }

  // ===== Photo Handlers =====
  async function compressImageDataUrl(dataUrl: string, maxSide = 1024, quality = 0.78): Promise<string> {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  async function runVisionAnalysis(opts: { filename?: string; imageBase64?: string; hint?: string }) {
    setAnalyzingPhoto(true);
    setPhotoError(null);
    setEditingVisionIdx(null);
    try {
      const res = await kryoApi.analyzeMealVision(opts);
      setVisionItems(res.items || []);
      setVisionModel(res.model || '');
      if (!res.items || res.items.length === 0) {
        setPhotoError('Could not detect any foods. Try a clearer photo.');
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Analysis failed. Try again.');
    } finally {
      setAnalyzingPhoto(false);
    }
  }

  const handleCapturePhoto = () => {
    if (!videoRef.current || !cameraActive) {
      fileRef.current?.click();
      return;
    }
    const video = videoRef.current;
    const rawW = video.videoWidth || 720;
    const rawH = video.videoHeight || 960;
    const scale = Math.min(1, 1024 / Math.max(rawW, rawH));
    const w = Math.max(1, Math.round(rawW * scale));
    const h = Math.max(1, Math.round(rawH * scale));
    const canvas = canvasRef.current || document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    stopCamera();
    setPreviewUrl(dataUrl);
    runVisionAnalysis({ filename: `scan-${Date.now()}.jpg`, imageBase64: dataUrl });
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input immediately so file reference isn't held
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose a valid image file.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setPhotoError('Image must be smaller than 15 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) return;
      stopCamera();
      const compressed = await compressImageDataUrl(rawUrl, 1024, 0.78);
      setPreviewUrl(compressed);
      runVisionAnalysis({ filename: file.name, imageBase64: compressed });
    };
    reader.readAsDataURL(file);
  };

  const handleLabelPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setScanningLabel(true);
    setBarcodeError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const rawUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawUrl) return;
        const compressed = await compressImageDataUrl(rawUrl, 1024, 0.8);
        const res = await kryoApi.analyzeNutritionLabel({ imageBase64: compressed });
        if (res.found) {
          setNewProd({
            brand: res.brand || '',
            name: res.name || '',
            servingGrams: String(res.servingGrams || 100),
            kcal: res.kcal ? String(res.kcal) : '',
            p: res.p ? String(res.p) : '',
            c: res.c ? String(res.c) : '',
            f: res.f ? String(res.f) : ''
          });
        } else {
          setBarcodeError('Could not read the nutrition label. Enter values manually below.');
        }
      } catch {
        setBarcodeError('Label scan failed. Enter values manually below.');
      } finally {
        setScanningLabel(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveNewBarcodeProduct = async () => {
    if (!lastMissingUpc || !newProd.name.trim()) {
      setBarcodeError('Please enter at least the product name.');
      return;
    }
    setSavingBarcodeProd(true);
    setBarcodeError(null);
    try {
      const servingG = Math.max(1, Math.round(Number(newProd.servingGrams) || 100));
      const saved = await kryoApi.saveBarcodeProduct({
        upc: lastMissingUpc,
        brand: newProd.brand.trim() || 'Custom',
        name: newProd.name.trim(),
        servingSize: `${servingG}g`,
        servingGrams: servingG,
        kcal: Math.round(Number(newProd.kcal) || 0),
        p: Math.round((Number(newProd.p) || 0) * 10) / 10,
        c: Math.round((Number(newProd.c) || 0) * 10) / 10,
        f: Math.round((Number(newProd.f) || 0) * 10) / 10
      });
      stopCamera();
      setShowAddBarcodeForm(false);
      setBarcodeProduct(saved);
      setMultiplier(1);
      setLastMissingUpc(null);
    } catch (err) {
      setBarcodeError(err instanceof Error ? err.message : 'Could not save product');
    } finally {
      setSavingBarcodeProd(false);
    }
  };

  const saveVisionItemEdit = async (idx: number, useAiRecalc: boolean) => {
    const current = visionItems[idx];
    if (!current) return;
    const nextName = visionEditName.trim() || current.name;
    const parsedG = Number(visionEditGrams.trim());
    const nextGrams =
      visionEditGrams.trim() !== '' && Number.isFinite(parsedG) && parsedG > 0
        ? Math.round(parsedG)
        : current.grams;

    if (!useAiRecalc) {
      setVisionItems(prev =>
        prev.map((it, i) => (i === idx ? { ...it, name: nextName, grams: nextGrams } : it))
      );
      setEditingVisionIdx(null);
      return;
    }

    setRecalcLoading(true);
    try {
      const res = await kryoApi.parseNaturalLog(`${nextGrams}g ${nextName}`);
      const best = res.items?.[0];
      if (best) {
        const ratio = 100 / Math.max(1, best.grams);
        setVisionItems(prev =>
          prev.map((it, i) =>
            i === idx
              ? {
                  ...it,
                  name: best.name || nextName,
                  art: best.art || it.art,
                  grams: best.grams || nextGrams,
                  kcalPer100: Math.round(best.kcal * ratio),
                  pPer100: Math.round(best.p * ratio * 10) / 10,
                  cPer100: Math.round(best.c * ratio * 10) / 10,
                  fPer100: Math.round(best.f * ratio * 10) / 10
                }
              : it
          )
        );
      } else {
        setVisionItems(prev =>
          prev.map((it, i) => (i === idx ? { ...it, name: nextName, grams: nextGrams } : it))
        );
      }
      setEditingVisionIdx(null);
    } finally {
      setRecalcLoading(false);
    }
  };

  // ===== AI Handlers =====
  async function handleParsePrompt(textOverride?: string) {
    const query = (textOverride ?? aiPrompt).trim();
    if (!query) return;
    if (textOverride) setAiPrompt(textOverride);
    setParsingAi(true);
    setAiError(null);
    setEditingIdx(null);
    setShowSaveCustom(false);
    try {
      const res = await kryoApi.parseNaturalLog(query);
      setParsedItems(res.items || []);
      if (!res.items || res.items.length === 0) {
        setAiError('No foods matched. Try including amounts like "2 eggs" or "150g rice".');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not analyze meal');
    } finally {
      setParsingAi(false);
    }
  }

  const adjustParsedGrams = (idx: number, delta: number) => {
    setParsedItems(prev =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const nextGrams = Math.max(10, item.grams + delta);
        const ratio = nextGrams / Math.max(1, item.grams);
        return {
          ...item,
          grams: nextGrams,
          kcal: Math.round(item.kcal * ratio),
          p: Math.round(item.p * ratio * 10) / 10,
          c: Math.round(item.c * ratio * 10) / 10,
          f: Math.round(item.f * ratio * 10) / 10
        };
      })
    );
  };

  const startEditingItem = (idx: number, item: ParsedNaturalItem) => {
    setEditingIdx(idx);
    setEditDraft({
      name: item.name,
      grams: String(item.grams),
      kcal: String(item.kcal),
      p: String(item.p),
      c: String(item.c),
      f: String(item.f)
    });
  };

  const discardEditingItem = () => {
    setEditingIdx(null);
  };

  const parseDraftNum = (raw: string, fallback = 0) => {
    const cleaned = raw.trim();
    if (!cleaned) return fallback;
    const n = Number(cleaned);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };

  const saveEditingItem = (idx: number) => {
    setParsedItems(prev =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              name: editDraft.name.trim() || item.name,
              grams: Math.round(parseDraftNum(editDraft.grams, item.grams)),
              kcal: Math.round(parseDraftNum(editDraft.kcal, item.kcal)),
              p: Math.round(parseDraftNum(editDraft.p, item.p) * 10) / 10,
              c: Math.round(parseDraftNum(editDraft.c, item.c) * 10) / 10,
              f: Math.round(parseDraftNum(editDraft.f, item.f) * 10) / 10
            }
          : item
      )
    );
    setEditingIdx(null);
  };

  const selectedVision = visionItems.filter(i => i.selected);
  const visionTotalKcal = selectedVision.reduce(
    (s, i) => s + Math.round((i.grams / 100) * i.kcalPer100),
    0
  );
  const visionTotalP =
    Math.round(selectedVision.reduce((s, i) => s + (i.grams / 100) * i.pPer100, 0) * 10) / 10;
  const visionTotalC =
    Math.round(selectedVision.reduce((s, i) => s + (i.grams / 100) * i.cPer100, 0) * 10) / 10;
  const visionTotalF =
    Math.round(selectedVision.reduce((s, i) => s + (i.grams / 100) * i.fPer100, 0) * 10) / 10;

  const aiTotals = parsedItems.reduce(
    (acc, i) => ({
      kcal: acc.kcal + i.kcal,
      p: acc.p + i.p,
      c: acc.c + i.c,
      f: acc.f + i.f
    }),
    { kcal: 0, p: 0, c: 0, f: 0 }
  );

  const modeMeta: Record<CaptureMode, { title: string }> = {
    photo: { title: 'Photo Scan' },
    barcode: { title: 'Barcode' },
    ai: { title: 'AI Describe' }
  };

  const modeIndex = mode === 'photo' ? 0 : mode === 'barcode' ? 1 : 2;

  return (
    <div className="relative h-full min-h-[100dvh] md:min-h-[820px] bg-frost flex flex-col">
      <canvas ref={canvasRef} className="hidden" />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoSelect}
        className="hidden"
      />

      {/* Persistent Header (never jumps) */}
      <div className="px-4 pt-4 pb-2 flex items-center justify-between shrink-0 z-10">
        <button
          onClick={() => {
            stopCamera();
            setPreviewUrl(null);
            setVisionItems([]);
            onNavigate('add-meal');
          }}
          aria-label="Back to Add Meal"
          className="w-9 h-9 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
        >
          <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
        </button>

        <h2 className="text-[18px] font-extrabold tracking-tight text-obsidian leading-none">
          {modeMeta[mode].title}
        </h2>

        <button
          onClick={() => {
            stopCamera();
            onNavigate('dashboard');
          }}
          aria-label="Close"
          className="w-9 h-9 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
        >
          <X className="w-4 h-4 stroke-[2.4]" />
        </button>
      </div>

      {/* Scrollable Stage Content with Smooth iOS Transition */}
      <div className="flex-1 overflow-y-auto phone-scroll px-4 pb-28 pt-1">
        <div key={mode} className="ios-mode-enter space-y-3.5">
          {/* ================= PHOTO SCAN MODE ================= */}
          {mode === 'photo' && (
            <>
              {/* Framed Rounded Camera Card (generous size, NOT full-screen) */}
              <div className="relative w-full h-[63dvh] min-h-[470px] max-h-[570px] rounded-[30px] overflow-hidden bg-[#0F172A] shadow-lg border border-slate-900/10">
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
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center bg-gradient-to-b from-[#162033] to-[#0B101D]">
                    <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center mb-3">
                      <Camera className="w-6 h-6 text-white/80 stroke-[1.8]" />
                    </div>
                    <p className="text-[13px] font-bold text-white/90">Ready to scan your meal</p>
                    <p className="text-[11px] text-white/50 mt-1 max-w-[220px]">
                      Allow camera access or pick a photo from your library.
                    </p>
                  </div>
                )}

                {/* Top Card Controls */}
                <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
                  {previewUrl ? (
                    <button
                      onClick={() => {
                        setPreviewUrl(null);
                        setVisionItems([]);
                        setPhotoError(null);
                      }}
                      aria-label="Retake photo"
                      className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white flex items-center justify-center active:scale-95 transition"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      onClick={toggleTorch}
                      disabled={!hasTorch}
                      aria-label="Toggle flash"
                      className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition active:scale-95 ${
                        torchOn
                          ? 'bg-amber-400 border-amber-300 text-black'
                          : 'bg-black/45 border-white/15 text-white disabled:opacity-35'
                      }`}
                    >
                      {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                    </button>
                  )}
                </div>

                {/* DEAD-CENTER Scanner Cube */}
                {!previewUrl && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="relative w-52 h-52">
                      <div className="absolute top-0 left-0 w-9 h-9 border-t-[3px] border-l-[3px] border-white/90 rounded-tl-3xl" />
                      <div className="absolute top-0 right-0 w-9 h-9 border-t-[3px] border-r-[3px] border-white/90 rounded-tr-3xl" />
                      <div className="absolute bottom-0 left-0 w-9 h-9 border-b-[3px] border-l-[3px] border-white/90 rounded-bl-3xl" />
                      <div className="absolute bottom-0 right-0 w-9 h-9 border-b-[3px] border-r-[3px] border-white/90 rounded-br-3xl" />
                      {cameraReady && (
                        <div className="scanner-sweep absolute left-3 right-3 h-[2px] bg-gradient-to-r from-transparent via-white to-transparent shadow-[0_0_14px_rgba(255,255,255,0.85)]" />
                      )}
                    </div>
                  </div>
                )}

                {analyzingPhoto && (
                  <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] flex items-center justify-center z-10">
                    <div className="px-4 py-2 rounded-full bg-black/65 border border-white/15 text-xs font-bold text-white flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-lime-400 animate-pulse" />
                      Analyzing meal...
                    </div>
                  </div>
                )}
              </div>

              {/* Camera Action Controls (below frame) */}
              {!previewUrl && (
                <div className="flex items-center justify-center gap-7 pt-1">
                  <button
                    onClick={() => fileRef.current?.click()}
                    aria-label="Choose from gallery"
                    className="w-12 h-12 rounded-full bg-white shadow-sm border border-slate-900/5 flex items-center justify-center text-obsidian active:scale-95 transition"
                  >
                    <ImageIcon className="w-5 h-5 stroke-[2]" />
                  </button>

                  <button
                    onClick={handleCapturePhoto}
                    aria-label="Capture photo"
                    className="w-[68px] h-[68px] rounded-full border-[3.5px] border-cobalt p-1 flex items-center justify-center active:scale-90 transition-transform shadow-sm"
                  >
                    <span className="w-full h-full rounded-full bg-cobalt block" />
                  </button>

                  <button
                    onClick={() => {
                      stopCamera();
                      onOpenSearch();
                    }}
                    aria-label="Search food"
                    className="w-12 h-12 rounded-full bg-white shadow-sm border border-slate-900/5 flex items-center justify-center text-obsidian active:scale-95 transition"
                  >
                    <Search className="w-5 h-5 stroke-[2]" />
                  </button>
                </div>
              )}

              {/* Photo Result Sheet */}
              {previewUrl && !analyzingPhoto && (
                <div className="segment-card p-4 space-y-3 sheet-slide-up">
                  {photoError && (
                    <div className="p-3 rounded-2xl bg-amber-50 text-amber-800 text-xs font-semibold flex items-center justify-between gap-2">
                      <span>{photoError}</span>
                      <button
                        onClick={() => {
                          setPreviewUrl(null);
                          setPhotoError(null);
                        }}
                        className="px-3 py-1 rounded-full bg-white text-obsidian text-[11px] font-bold shrink-0"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {visionItems.length > 0 && (
                    <>
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-[16px] font-extrabold text-obsidian">
                              {selectedVision.length} item{selectedVision.length === 1 ? '' : 's'} found
                            </h3>
                            {visionModel && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold ${
                                  visionModel.toLowerCase().includes('gemini')
                                    ? 'bg-violet-50 text-violet-600'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {visionModel.toLowerCase().includes('gemini') ? 'Gemini AI' : 'Estimate'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">Tap pencil to fix any wrong food</p>
                        </div>
                        <div className="px-3 py-1.5 rounded-2xl bg-orange-50 text-orange-700 font-extrabold text-sm tabular-nums flex items-center gap-1">
                          <i className="ph-duotone ph-fire text-base text-orange-500" />
                          {visionTotalKcal}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                        <div className="p-2 rounded-2xl bg-emerald-50">
                          <div className="text-[10px] font-semibold text-emerald-600">Protein</div>
                          <div className="text-xs font-extrabold text-emerald-700">{visionTotalP}g</div>
                        </div>
                        <div className="p-2 rounded-2xl bg-yellow-50">
                          <div className="text-[10px] font-semibold text-yellow-600">Carbs</div>
                          <div className="text-xs font-extrabold text-yellow-700">{visionTotalC}g</div>
                        </div>
                        <div className="p-2 rounded-2xl bg-orange-50">
                          <div className="text-[10px] font-semibold text-orange-600">Fat</div>
                          <div className="text-xs font-extrabold text-orange-700">{visionTotalF}g</div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {visionItems.map((item, idx) => {
                          const itemKcal = Math.round((item.grams / 100) * item.kcalPer100);
                          return (
                            <div
                              key={item.id}
                              className={`p-2.5 rounded-2xl bg-frost transition ${
                                item.selected ? 'opacity-100' : 'opacity-45'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                              <button
                                onClick={() =>
                                  setVisionItems(prev =>
                                    prev.map((it, i) =>
                                      i === idx ? { ...it, selected: !it.selected } : it
                                    )
                                  )
                                }
                                className="flex items-center gap-2 min-w-0 flex-1 text-left"
                              >
                                <div
                                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                    item.selected
                                      ? 'bg-cobalt text-white'
                                      : 'border border-slate-300 bg-white'
                                  }`}
                                >
                                  {item.selected && <Check className="w-3 h-3 stroke-[3]" />}
                                </div>
                                <FoodBadge art={item.art} name={item.name} sizeClass="w-8 h-8" iconSize="text-base" />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-obsidian truncate">
                                    {item.name}
                                  </div>
                                  <div className="text-[10px] font-semibold text-slate-500 tabular-nums">
                                    {itemKcal} kcal
                                  </div>
                                </div>
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  aria-label="Edit item"
                                  onClick={() => {
                                    if (editingVisionIdx === idx) {
                                      setEditingVisionIdx(null);
                                    } else {
                                      setEditingVisionIdx(idx);
                                      setVisionEditName(item.name);
                                      setVisionEditGrams(String(item.grams));
                                    }
                                  }}
                                  className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
                                    editingVisionIdx === idx
                                      ? 'bg-cobalt text-white'
                                      : 'bg-white text-slate-500 shadow-xs'
                                  }`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <div className="flex items-center gap-0.5 bg-white rounded-full p-0.5 shadow-xs">
                                  <button
                                    onClick={() =>
                                      setVisionItems(prev =>
                                        prev.map((it, i) =>
                                          i === idx ? { ...it, grams: Math.max(10, it.grams - 10) } : it
                                        )
                                      )
                                    }
                                    className="w-6 h-6 rounded-full text-xs font-extrabold text-obsidian"
                                  >
                                    −
                                  </button>
                                  <span className="text-[10.5px] font-bold w-8 text-center text-obsidian tabular-nums">
                                    {item.grams}g
                                  </span>
                                  <button
                                    onClick={() =>
                                      setVisionItems(prev =>
                                        prev.map((it, i) =>
                                          i === idx ? { ...it, grams: it.grams + 10 } : it
                                        )
                                      )
                                    }
                                    className="w-6 h-6 rounded-full text-xs font-extrabold text-obsidian"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            </div>

                            {editingVisionIdx === idx && (
                              <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 space-y-2 ios-fade-up">
                                <div className="flex gap-1.5">
                                  <input
                                    type="text"
                                    value={visionEditName}
                                    onChange={e => setVisionEditName(e.target.value)}
                                    placeholder="e.g. Tuna instead of salmon"
                                    className="flex-1 px-3 py-1.5 rounded-xl bg-white text-xs font-bold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                                  />
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={visionEditGrams}
                                    onChange={e => setVisionEditGrams(e.target.value)}
                                    placeholder="g"
                                    className="w-16 px-2 py-1.5 rounded-xl bg-white text-xs font-bold text-obsidian text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                                  />
                                </div>
                                <div className="grid grid-cols-3 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingVisionIdx(null)}
                                    className="py-1.5 rounded-full bg-white text-slate-600 text-[11px] font-bold shadow-xs"
                                  >
                                    Discard
                                  </button>
                                  <button
                                    type="button"
                                    disabled={recalcLoading}
                                    onClick={() => saveVisionItemEdit(idx, false)}
                                    className="py-1.5 rounded-full bg-white text-cobalt text-[11px] font-bold shadow-xs"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    disabled={recalcLoading}
                                    onClick={() => saveVisionItemEdit(idx, true)}
                                    className="py-1.5 rounded-full bg-violet-600 text-white text-[11px] font-bold disabled:opacity-50"
                                  >
                                    {recalcLoading ? '...' : 'AI Recalc'}
                                  </button>
                                </div>
                              </div>
                            )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Optional correction / portion hint to help Gemini */}
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={photoHint}
                          onChange={e => setPhotoHint(e.target.value)}
                          placeholder="Add detail or correction (e.g. 200g chicken)"
                          className="flex-1 px-3 py-2 rounded-full bg-frost text-[11.5px] font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/25"
                        />
                        <button
                          type="button"
                          disabled={!photoHint.trim() || analyzingPhoto}
                          onClick={() => {
                            if (previewUrl) {
                              runVisionAnalysis({
                                imageBase64: previewUrl,
                                hint: photoHint.trim()
                              });
                            }
                          }}
                          className="px-3 py-2 rounded-full bg-cobalt-soft text-cobalt text-[11px] font-bold disabled:opacity-45 shrink-0"
                        >
                          Update
                        </button>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewUrl(null);
                            setVisionItems([]);
                            setPhotoError(null);
                            setPhotoHint('');
                          }}
                          className="px-4 py-3 rounded-full bg-frost text-slate-600 text-xs font-bold active:scale-95 transition shrink-0"
                        >
                          Discard
                        </button>
                        <button
                          disabled={selectedVision.length === 0 || loggingPhoto}
                          onClick={async () => {
                            setLoggingPhoto(true);
                            try {
                              await onLogVisionMeal(selectedVision);
                            } finally {
                              setLoggingPhoto(false);
                            }
                          }}
                          className="flex-1 py-3 rounded-full bg-cobalt disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition"
                        >
                          <Check className="w-4 h-4 stroke-[2.6]" />
                          <span>{loggingPhoto ? 'Logging...' : `Log Meal (${visionTotalKcal} kcal)`}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}

          {/* ================= BARCODE MODE ================= */}
          {mode === 'barcode' && (
            <>
              {!barcodeProduct ? (
                <>
                  {/* Framed Rounded Barcode Camera Card */}
                  <div className="relative w-full h-[63dvh] min-h-[470px] max-h-[570px] rounded-[30px] overflow-hidden bg-[#0F172A] shadow-lg border border-slate-900/10">
                    {cameraActive ? (
                      <video
                        ref={videoRef}
                        muted
                        playsInline
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center bg-gradient-to-b from-[#162033] to-[#0B101D]">
                        <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center mb-3">
                          <ScanBarcode className="w-6 h-6 text-white/80 stroke-[1.8]" />
                        </div>
                        <p className="text-[13px] font-bold text-white/90">Scan a barcode</p>
                        <p className="text-[11px] text-white/50 mt-1 max-w-[220px]">
                          Align the package barcode inside the centered frame.
                        </p>
                      </div>
                    )}

                    {/* Top Flash Button */}
                    <div className="absolute top-3 right-3 z-20">
                      <button
                        onClick={toggleTorch}
                        disabled={!hasTorch}
                        aria-label="Toggle flash"
                        className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition active:scale-95 ${
                          torchOn
                            ? 'bg-amber-400 border-amber-300 text-black'
                            : 'bg-black/45 border-white/15 text-white disabled:opacity-35'
                        }`}
                      >
                        {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* DEAD-CENTER Barcode Cube */}
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="relative w-64 h-36">
                        <div className="absolute top-0 left-0 w-9 h-9 border-t-[3px] border-l-[3px] border-lime-400 rounded-tl-2xl" />
                        <div className="absolute top-0 right-0 w-9 h-9 border-t-[3px] border-r-[3px] border-lime-400 rounded-tr-2xl" />
                        <div className="absolute bottom-0 left-0 w-9 h-9 border-b-[3px] border-l-[3px] border-lime-400 rounded-bl-2xl" />
                        <div className="absolute bottom-0 right-0 w-9 h-9 border-b-[3px] border-r-[3px] border-lime-400 rounded-br-2xl" />
                        {(cameraReady || barcodeLoading) && (
                          <div className="scanner-sweep absolute left-3 right-3 h-[2px] bg-gradient-to-r from-transparent via-lime-400 to-transparent shadow-[0_0_16px_#84CC16]" />
                        )}
                      </div>
                    </div>

                    {!detectorSupported && cameraActive && (
                      <div className="absolute bottom-3 left-3 right-3 text-center">
                        <span className="px-3 py-1 rounded-full bg-black/55 text-white/85 text-[10.5px] font-semibold">
                          Use manual entry if auto-scan is unavailable
                        </span>
                      </div>
                    )}
                  </div>

                  {barcodeError && (
                    <div className="p-3 rounded-2xl bg-amber-50 text-amber-800 text-xs font-semibold text-center space-y-2">
                      <div>{barcodeError}</div>
                      {lastMissingUpc && !showAddBarcodeForm && (
                        <button
                          type="button"
                          onClick={() => {
                            stopCamera();
                            setShowAddBarcodeForm(true);
                            setNewProd({
                              brand: '',
                              name: '',
                              servingGrams: '100',
                              kcal: '',
                              p: '',
                              c: '',
                              f: ''
                            });
                          }}
                          className="w-full py-2.5 rounded-full bg-cobalt text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Add This Product with AI</span>
                        </button>
                      )}
                    </div>
                  )}

                  {showAddBarcodeForm && lastMissingUpc && (
                    <div className="segment-card p-4 space-y-3 sheet-slide-up">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-[15px] font-extrabold text-obsidian leading-tight">
                            Save Barcode Product
                          </h3>
                          <p className="text-[10.5px] text-slate-400 tabular-nums mt-0.5">
                            UPC {lastMissingUpc} · Future scans will auto-find it
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAddBarcodeForm(false)}
                          className="w-7 h-7 rounded-full bg-frost text-slate-500 flex items-center justify-center"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <input
                        ref={labelFileRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleLabelPhotoSelect}
                        className="hidden"
                      />

                      <button
                        type="button"
                        disabled={scanningLabel}
                        onClick={() => labelFileRef.current?.click()}
                        className="w-full py-2.5 rounded-full bg-violet-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition disabled:opacity-55"
                      >
                        <Camera className="w-4 h-4" />
                        <span>
                          {scanningLabel ? 'Reading label with AI...' : 'Scan Nutrition Label (AI)'}
                        </span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newProd.brand}
                          onChange={e => setNewProd(p => ({ ...p, brand: e.target.value }))}
                          placeholder="Brand"
                          className="px-3 py-2 rounded-xl bg-frost text-xs font-semibold text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/25"
                        />
                        <input
                          type="text"
                          value={newProd.name}
                          onChange={e => setNewProd(p => ({ ...p, name: e.target.value }))}
                          placeholder="Product name *"
                          className="px-3 py-2 rounded-xl bg-frost text-xs font-semibold text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/25"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2 tabular-nums">
                        <label className="block space-y-0.5">
                          <span className="text-[10px] font-bold text-slate-400 px-1">Serving (g)</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={newProd.servingGrams}
                            onChange={e => setNewProd(p => ({ ...p, servingGrams: e.target.value }))}
                            className="w-full px-3 py-2 rounded-xl bg-frost text-xs font-bold text-obsidian focus:outline-none"
                          />
                        </label>
                        <label className="block space-y-0.5">
                          <span className="text-[10px] font-bold text-orange-600 px-1">Calories (kcal)</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={newProd.kcal}
                            onChange={e => setNewProd(p => ({ ...p, kcal: e.target.value }))}
                            placeholder="0"
                            className="w-full px-3 py-2 rounded-xl bg-orange-50 text-xs font-bold text-orange-700 focus:outline-none"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-3 gap-2 tabular-nums">
                        <label className="block space-y-0.5">
                          <span className="text-[10px] font-bold text-emerald-600 px-1">Protein (g)</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={newProd.p}
                            onChange={e => setNewProd(p => ({ ...p, p: e.target.value }))}
                            placeholder="0"
                            className="w-full px-2 py-2 rounded-xl bg-emerald-50 text-xs font-bold text-emerald-700 text-center focus:outline-none"
                          />
                        </label>
                        <label className="block space-y-0.5">
                          <span className="text-[10px] font-bold text-yellow-600 px-1">Carbs (g)</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={newProd.c}
                            onChange={e => setNewProd(p => ({ ...p, c: e.target.value }))}
                            placeholder="0"
                            className="w-full px-2 py-2 rounded-xl bg-yellow-50 text-xs font-bold text-yellow-700 text-center focus:outline-none"
                          />
                        </label>
                        <label className="block space-y-0.5">
                          <span className="text-[10px] font-bold text-orange-600 px-1">Fat (g)</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={newProd.f}
                            onChange={e => setNewProd(p => ({ ...p, f: e.target.value }))}
                            placeholder="0"
                            className="w-full px-2 py-2 rounded-xl bg-orange-50 text-xs font-bold text-orange-700 text-center focus:outline-none"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setShowAddBarcodeForm(false)}
                          className="py-2.5 rounded-full bg-frost text-slate-600 text-xs font-bold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingBarcodeProd || !newProd.name.trim()}
                          onClick={handleSaveNewBarcodeProduct}
                          className="py-2.5 rounded-full bg-cobalt text-white text-xs font-bold disabled:opacity-45"
                        >
                          {savingBarcodeProd ? 'Saving...' : 'Save Product'}
                        </button>
                      </div>
                    </div>
                  )}

                  {showManualUpc ? (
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
                        className="flex-1 px-4 py-3 rounded-full bg-white shadow-xs border border-slate-900/5 text-xs font-semibold text-obsidian tabular-nums focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                      />
                      <button
                        type="submit"
                        disabled={barcodeLoading || !upcInput.trim()}
                        className="px-5 py-3 rounded-full bg-cobalt text-white text-xs font-bold disabled:opacity-50 active:scale-95 transition"
                      >
                        {barcodeLoading ? '...' : 'Find'}
                      </button>
                    </form>
                  ) : (
                    <button
                      onClick={() => setShowManualUpc(true)}
                      className="liquid-glass-btn w-full py-3 rounded-full text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition"
                    >
                      <Keyboard className="w-4 h-4" />
                      <span>Enter Barcode Manually</span>
                    </button>
                  )}
                </>
              ) : (
                <div className="segment-card p-4 space-y-4 sheet-slide-up">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FoodBadge art={barcodeProduct.art} name={barcodeProduct.name} sizeClass="w-12 h-12" iconSize="text-2xl" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-cobalt truncate">
                          {barcodeProduct.brand}
                        </div>
                        <h3 className="text-[17px] font-extrabold text-obsidian leading-tight truncate">
                          {barcodeProduct.name}
                        </h3>
                        <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                          {barcodeProduct.servingSize} · {barcodeProduct.upc}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setBarcodeProduct(null);
                        setUpcInput('');
                      }}
                      className="w-8 h-8 rounded-full bg-frost text-obsidian flex items-center justify-center shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Nutri-Grade Bar */}
                  <div className="flex items-center gap-1.5">
                    {NUTRI_GRADES.map(grade => {
                      const active = barcodeProduct.nutriGrade?.toUpperCase() === grade;
                      return (
                        <div
                          key={grade}
                          className={`flex-1 rounded-xl flex items-center justify-center font-extrabold text-xs transition ${
                            active
                              ? `${GRADE_COLORS[grade]} h-9 ring-2 ring-offset-2 ring-slate-900/15 shadow-sm`
                              : 'bg-frost text-slate-400 h-7'
                          }`}
                        >
                          {grade}
                        </div>
                      );
                    })}
                  </div>

                  {(() => {
                    const baseG = barcodeProduct.servingGrams || 100;
                    const parsedG = Number(customBarcodeGrams.trim());
                    const hasCustom =
                      customBarcodeGrams.trim() !== '' && Number.isFinite(parsedG) && parsedG > 0;
                    const effectiveMult = hasCustom ? parsedG / baseG : multiplier;

                    return (
                      <>
                        <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                          <div className="p-2.5 rounded-2xl bg-orange-50">
                            <div className="text-[10px] font-semibold text-orange-600">kcal</div>
                            <div className="text-sm font-extrabold text-orange-700 mt-0.5">
                              {Math.round(barcodeProduct.kcal * effectiveMult)}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-2xl bg-emerald-50">
                            <div className="text-[10px] font-semibold text-emerald-600">Protein</div>
                            <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
                              {(barcodeProduct.p * effectiveMult).toFixed(1)}g
                            </div>
                          </div>
                          <div className="p-2.5 rounded-2xl bg-yellow-50">
                            <div className="text-[10px] font-semibold text-yellow-600">Carbs</div>
                            <div className="text-sm font-extrabold text-yellow-700 mt-0.5">
                              {(barcodeProduct.c * effectiveMult).toFixed(1)}g
                            </div>
                          </div>
                          <div className="p-2.5 rounded-2xl bg-orange-50">
                            <div className="text-[10px] font-semibold text-orange-600">Fat</div>
                            <div className="text-sm font-extrabold text-orange-700 mt-0.5">
                              {(barcodeProduct.f * effectiveMult).toFixed(1)}g
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 p-2.5 rounded-2xl bg-frost">
                          <div className="flex items-center justify-between gap-1.5">
                            {MULTIPLIERS.map(m => (
                              <button
                                key={m}
                                onClick={() => {
                                  setMultiplier(m);
                                  setCustomBarcodeGrams('');
                                }}
                                className={`flex-1 py-1.5 rounded-full text-xs font-bold tabular-nums transition ${
                                  !hasCustom && multiplier === m
                                    ? 'bg-cobalt text-white shadow-xs'
                                    : 'bg-white text-slate-600'
                                }`}
                              >
                                {m}x
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={customBarcodeGrams}
                            onChange={e => setCustomBarcodeGrams(e.target.value)}
                            placeholder={`Custom grams (serving is ${baseG}g)`}
                            className="w-full px-3.5 py-2 rounded-full bg-white text-xs font-semibold text-obsidian placeholder-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-cobalt/25"
                          />
                        </div>

                        <button
                          disabled={loggingBarcode}
                          onClick={async () => {
                            setLoggingBarcode(true);
                            try {
                              await onLogBarcode(barcodeProduct, effectiveMult);
                            } finally {
                              setLoggingBarcode(false);
                            }
                          }}
                          className="w-full py-3.5 rounded-full bg-cobalt disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition"
                        >
                          <Check className="w-4 h-4 stroke-[2.6]" />
                          <span>
                            {loggingBarcode
                              ? 'Logging...'
                              : `Log ${hasCustom ? `${Math.round(parsedG)}g` : `${multiplier}x`} (${Math.round(barcodeProduct.kcal * effectiveMult)} kcal)`}
                          </span>
                        </button>
                      </>
                    );
                  })()}
                </div>
              )}
            </>
          )}

          {/* ================= AI DESCRIBE + SAVE CUSTOM MEAL ================= */}
          {mode === 'ai' && (
            <>
              <div className="segment-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-extrabold text-obsidian">Describe meal or recipe</span>
                  </div>
                  {(aiPrompt || parsedItems.length > 0) && (
                    <button
                      onClick={() => {
                        setAiPrompt('');
                        setParsedItems([]);
                        setAiError(null);
                        setEditingIdx(null);
                        setShowSaveCustom(false);
                        setCustomMealName('');
                      }}
                      className="text-[11px] font-bold text-slate-400 hover:text-obsidian"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <textarea
                  rows={4}
                  value={aiPrompt}
                  onChange={e => setAiPrompt(e.target.value)}
                  placeholder="Tell AI what you ate or your full recipe, e.g. 200g grilled salmon, 150g jasmine rice and half an avocado..."
                  className="w-full p-3.5 rounded-2xl bg-frost text-[13.5px] font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30 resize-none leading-relaxed"
                />

                <button
                  disabled={parsingAi || !aiPrompt.trim()}
                  onClick={() => handleParsePrompt()}
                  className="w-full py-3 rounded-full bg-cobalt disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{parsingAi ? 'Analyzing...' : 'Analyze Meal'}</span>
                </button>

                {aiError && (
                  <div className="p-3 rounded-2xl bg-amber-50 text-amber-800 text-xs font-semibold">
                    {aiError}
                  </div>
                )}
              </div>

              {/* Example chips (only before analysis) */}
              {parsedItems.length === 0 && (
                <div className="space-y-1.5">
                  <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Try an example
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {EXAMPLE_PROMPTS.map(ex => (
                      <button
                        key={ex}
                        onClick={() => handleParsePrompt(ex)}
                        className="px-3 py-1.5 rounded-full bg-white border border-slate-900/5 shadow-xs text-[11.5px] font-semibold text-obsidian active:scale-95 transition"
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Editable AI Breakdown + Save as Custom Meal */}
              {parsedItems.length > 0 && (
                <div className="segment-card p-4 space-y-3 sheet-slide-up">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-[16px] font-extrabold text-obsidian">Breakdown</h3>
                      <p className="text-[11px] text-slate-500">Tap pencil to edit any item</p>
                    </div>
                    <div className="px-3 py-1.5 rounded-2xl bg-orange-50 text-orange-700 font-extrabold text-sm tabular-nums flex items-center gap-1">
                      <i className="ph-duotone ph-fire text-base text-orange-500" />
                      {Math.round(aiTotals.kcal)}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                    <div className="p-2 rounded-2xl bg-emerald-50">
                      <div className="text-[10px] font-semibold text-emerald-600">Protein</div>
                      <div className="text-xs font-extrabold text-emerald-700">
                        {aiTotals.p.toFixed(1)}g
                      </div>
                    </div>
                    <div className="p-2 rounded-2xl bg-yellow-50">
                      <div className="text-[10px] font-semibold text-yellow-600">Carbs</div>
                      <div className="text-xs font-extrabold text-yellow-700">
                        {aiTotals.c.toFixed(1)}g
                      </div>
                    </div>
                    <div className="p-2 rounded-2xl bg-orange-50">
                      <div className="text-[10px] font-semibold text-orange-600">Fat</div>
                      <div className="text-xs font-extrabold text-orange-700">
                        {aiTotals.f.toFixed(1)}g
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {parsedItems.map((item, idx) => (
                      <div key={idx} className="p-2.5 rounded-2xl bg-frost space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <FoodBadge art={item.art} name={item.name} sizeClass="w-8 h-8" iconSize="text-base" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-obsidian truncate">
                                {item.name}
                              </div>
                              <div className="text-[10.5px] font-semibold text-slate-500 tabular-nums">
                                {item.kcal} kcal · P {item.p}g · C {item.c}g · F {item.f}g
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() =>
                                editingIdx === idx
                                  ? discardEditingItem()
                                  : startEditingItem(idx, item)
                              }
                              aria-label="Edit item"
                              className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
                                editingIdx === idx
                                  ? 'bg-cobalt text-white'
                                  : 'bg-white text-slate-500 shadow-xs'
                              }`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                setParsedItems(prev => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove item"
                              className="w-7 h-7 rounded-full bg-white text-slate-400 hover:text-rose-500 flex items-center justify-center shadow-xs"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {editingIdx === idx ? (
                          <div className="pt-2.5 border-t border-slate-200/70 space-y-2.5 ios-fade-up">
                            <label className="block space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                                Item Name
                              </span>
                              <input
                                type="text"
                                value={editDraft.name}
                                onChange={e =>
                                  setEditDraft(prev => ({ ...prev, name: e.target.value }))
                                }
                                placeholder="Food name"
                                className="w-full px-3 py-2 rounded-xl bg-white text-xs font-bold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                              />
                            </label>

                            <div className="grid grid-cols-2 gap-2 tabular-nums">
                              <label className="block space-y-1">
                                <span className="text-[10px] font-bold text-slate-400 px-1">
                                  Grams (g)
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={editDraft.grams}
                                  onChange={e =>
                                    setEditDraft(prev => ({ ...prev, grams: e.target.value }))
                                  }
                                  placeholder="0"
                                  className="w-full px-3 py-2 rounded-xl bg-white text-xs font-extrabold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                                />
                              </label>
                              <label className="block space-y-1">
                                <span className="text-[10px] font-bold text-orange-600 px-1">
                                  Calories (kcal)
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={editDraft.kcal}
                                  onChange={e =>
                                    setEditDraft(prev => ({ ...prev, kcal: e.target.value }))
                                  }
                                  placeholder="0"
                                  className="w-full px-3 py-2 rounded-xl bg-orange-50 text-xs font-extrabold text-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-400/40"
                                />
                              </label>
                            </div>

                            <div className="grid grid-cols-3 gap-2 tabular-nums">
                              <label className="block space-y-1">
                                <span className="text-[10px] font-bold text-emerald-600 px-1">
                                  Protein (g)
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={editDraft.p}
                                  onChange={e =>
                                    setEditDraft(prev => ({ ...prev, p: e.target.value }))
                                  }
                                  placeholder="0"
                                  className="w-full px-2 py-2 rounded-xl bg-emerald-50 text-xs font-extrabold text-emerald-700 text-center focus:outline-none focus:ring-2 focus:ring-emerald-400/40"
                                />
                              </label>
                              <label className="block space-y-1">
                                <span className="text-[10px] font-bold text-yellow-600 px-1">
                                  Carbs (g)
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={editDraft.c}
                                  onChange={e =>
                                    setEditDraft(prev => ({ ...prev, c: e.target.value }))
                                  }
                                  placeholder="0"
                                  className="w-full px-2 py-2 rounded-xl bg-yellow-50 text-xs font-extrabold text-yellow-700 text-center focus:outline-none focus:ring-2 focus:ring-yellow-400/40"
                                />
                              </label>
                              <label className="block space-y-1">
                                <span className="text-[10px] font-bold text-orange-600 px-1">
                                  Fat (g)
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={editDraft.f}
                                  onChange={e =>
                                    setEditDraft(prev => ({ ...prev, f: e.target.value }))
                                  }
                                  placeholder="0"
                                  className="w-full px-2 py-2 rounded-xl bg-orange-50 text-xs font-extrabold text-orange-700 text-center focus:outline-none focus:ring-2 focus:ring-orange-400/40"
                                />
                              </label>
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={discardEditingItem}
                                className="py-2 rounded-full bg-white text-slate-600 text-xs font-bold shadow-xs active:scale-95 transition"
                              >
                                Discard
                              </button>
                              <button
                                type="button"
                                onClick={() => saveEditingItem(idx)}
                                className="py-2 rounded-full bg-cobalt text-white text-xs font-bold shadow-xs active:scale-95 transition"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <div className="flex items-center gap-1 bg-white rounded-full p-0.5 shadow-xs">
                              <button
                                onClick={() => adjustParsedGrams(idx, -10)}
                                className="w-6 h-6 rounded-full text-obsidian text-xs font-extrabold"
                              >
                                −
                              </button>
                              <span className="text-[11px] font-bold w-9 text-center text-obsidian tabular-nums">
                                {item.grams}g
                              </span>
                              <button
                                onClick={() => adjustParsedGrams(idx, 10)}
                                className="w-6 h-6 rounded-full text-obsidian text-xs font-extrabold"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Save as Custom Meal expandable input */}
                  {showSaveCustom && (
                    <div className="p-2.5 rounded-2xl bg-cobalt-soft space-y-2 ios-fade-up">
                      <input
                        type="text"
                        autoFocus
                        value={customMealName}
                        onChange={e => setCustomMealName(e.target.value)}
                        placeholder="Custom meal name (e.g. Post-Workout Bowl)"
                        className="w-full px-3 py-2 rounded-xl bg-white text-xs font-bold text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                      />
                      <button
                        disabled={savingAi}
                        onClick={async () => {
                          setSavingAi(true);
                          try {
                            await onSaveAndLogCustomMeal(
                              customMealName.trim() ||
                                parsedItems.map(i => i.name.split(',')[0]).join(' & '),
                              parsedItems
                            );
                          } finally {
                            setSavingAi(false);
                          }
                        }}
                        className="w-full py-2.5 rounded-full bg-cobalt text-white text-xs font-bold active:scale-95 transition"
                      >
                        {savingAi ? 'Saving...' : 'Save as Custom Meal & Log'}
                      </button>
                    </div>
                  )}

                  <div className="flex gap-2 pt-0.5">
                    <button
                      onClick={() => setShowSaveCustom(v => !v)}
                      className="px-3.5 py-3 rounded-full bg-frost text-obsidian text-xs font-bold flex items-center gap-1.5 active:scale-95 transition shrink-0"
                    >
                      <BookmarkPlus className="w-4 h-4 text-cobalt" />
                      <span>Save</span>
                    </button>
                    <button
                      disabled={savingAi}
                      onClick={async () => {
                        setSavingAi(true);
                        try {
                          await onLogParsedMeal(
                            parsedItems,
                            parsedItems.map(i => i.name.split(',')[0]).join(' & '),
                            'AI QUICK'
                          );
                        } finally {
                          setSavingAi(false);
                        }
                      }}
                      className="flex-1 py-3 rounded-full bg-cobalt disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition"
                    >
                      <Check className="w-4 h-4 stroke-[2.6]" />
                      <span>Log ({Math.round(aiTotals.kcal)} kcal)</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Saved Custom Meals */}
              {savedMeals.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Saved Meals
                  </div>
                  <div className="space-y-2">
                    {savedMeals.map(recipe => (
                      <div
                        key={recipe.id}
                        className="segment-card p-3 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FoodBadge art={recipe.art} name={recipe.name} sizeClass="w-9 h-9" iconSize="text-lg" />
                          <div className="min-w-0">
                            <div className="text-[13px] font-bold text-obsidian truncate">
                              {recipe.name}
                            </div>
                            <div className="text-[10.5px] text-slate-500 tabular-nums">
                              {recipe.totalGrams}g · {recipe.totalKcal} kcal
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => onLogParsedMeal(recipe.items, recipe.name, 'CUSTOM MEAL')}
                          className="px-3.5 py-1.5 rounded-full bg-cobalt text-white text-[11px] font-bold active:scale-95 transition shrink-0"
                        >
                          Log
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Persistent iOS Liquid Glass Floating Mode Bubble Switcher */}
      <div className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-5 right-5 z-30 flex justify-center">
        <div className="glass-mode-bar relative grid grid-cols-3 p-1.5 rounded-full w-full max-w-[330px]">
          {/* Smooth sliding glass active pill */}
          <div
            aria-hidden="true"
            className="glass-mode-pill-active absolute top-1.5 bottom-1.5 left-1.5 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
            style={{
              width: 'calc((100% - 12px) / 3)',
              transform: `translateX(${modeIndex * 100}%)`
            }}
          />

          <button
            onClick={() => onModeChange('photo')}
            className={`relative z-10 py-2.5 px-2 rounded-full text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
              mode === 'photo' ? 'text-obsidian' : 'text-slate-500'
            }`}
          >
            <Camera className="w-4 h-4 stroke-[2.2]" />
            <span>Photo</span>
          </button>

          <button
            onClick={() => onModeChange('barcode')}
            className={`relative z-10 py-2.5 px-2 rounded-full text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
              mode === 'barcode' ? 'text-obsidian' : 'text-slate-500'
            }`}
          >
            <ScanBarcode className="w-4 h-4 stroke-[2.2]" />
            <span>Barcode</span>
          </button>

          <button
            onClick={() => onModeChange('ai')}
            className={`relative z-10 py-2.5 px-2 rounded-full text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
              mode === 'ai' ? 'text-obsidian' : 'text-slate-500'
            }`}
          >
            <Sparkles className="w-4 h-4 stroke-[2.2]" />
            <span>AI</span>
          </button>
        </div>
      </div>
    </div>
  );
}
