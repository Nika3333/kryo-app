import type { DbAdapter } from '../db/client.js';

export interface ParsedMealItem {
  name: string;
  art: string;
  grams: number;
  kcal: number;
  p: number;
  c: number;
  f: number;
}

export interface VisionDetectedItem {
  id: string;
  name: string;
  art: string;
  confidence: number;
  grams: number;
  kcalPer100: number;
  pPer100: number;
  cPer100: number;
  fPer100: number;
  selected: boolean;
}

interface NutritionPreset {
  keywords: string[];
  name: string;
  art: string;
  defaultGrams: number;
  kcalPer100: number;
  pPer100: number;
  cPer100: number;
  fPer100: number;
}

const NUTRITION_PRESETS: NutritionPreset[] = [
  {
    keywords: ['chicken', 'breast', 'poultry'],
    name: 'Chicken Breast, Grilled',
    art: 'ph-fork-knife',
    defaultGrams: 150,
    kcalPer100: 165,
    pPer100: 31,
    cPer100: 0,
    fPer100: 3.6
  },
  {
    keywords: ['jasmine', 'rice', 'basmati', 'white rice'],
    name: 'Jasmine Rice, Cooked',
    art: 'ph-bowl-food',
    defaultGrams: 150,
    kcalPer100: 130,
    pPer100: 2.7,
    cPer100: 28,
    fPer100: 0.3
  },
  {
    keywords: ['salmon', 'fish', 'tuna'],
    name: 'Grilled Atlantic Salmon',
    art: 'ph-fish',
    defaultGrams: 185,
    kcalPer100: 208,
    pPer100: 22.1,
    cPer100: 0,
    fPer100: 12.4
  },
  {
    keywords: ['avocado', 'guac'],
    name: 'Hass Avocado Halves',
    art: 'ph-avocado',
    defaultGrams: 80,
    kcalPer100: 160,
    pPer100: 2,
    cPer100: 8.5,
    fPer100: 14.7
  },
  {
    keywords: ['egg', 'eggs', 'omelette'],
    name: 'Whole Eggs, Cooked',
    art: 'ph-egg-crack',
    defaultGrams: 120,
    kcalPer100: 155,
    pPer100: 13,
    cPer100: 1.1,
    fPer100: 11
  },
  {
    keywords: ['oats', 'oatmeal', 'porridge'],
    name: 'Rolled Oats, Cooked',
    art: 'ph-grains',
    defaultGrams: 200,
    kcalPer100: 117,
    pPer100: 4.5,
    cPer100: 20,
    fPer100: 2.2
  },
  {
    keywords: ['banana'],
    name: 'Sliced Banana',
    art: 'ph-grains',
    defaultGrams: 110,
    kcalPer100: 89,
    pPer100: 1.1,
    cPer100: 22.8,
    fPer100: 0.3
  },
  {
    keywords: ['yogurt', 'skyr', 'greek'],
    name: 'Greek Yogurt 0%',
    art: 'ph-ice-cream',
    defaultGrams: 200,
    kcalPer100: 59,
    pPer100: 10,
    cPer100: 3.6,
    fPer100: 0.4
  },
  {
    keywords: ['whey', 'protein', 'shake', 'shaker'],
    name: 'Whey Isolate Shake',
    art: 'ph-brandy',
    defaultGrams: 34,
    kcalPer100: 382,
    pPer100: 79,
    cPer100: 5.9,
    fPer100: 4.4
  },
  {
    keywords: ['broccoli', 'greens', 'veggies', 'salad'],
    name: 'Steamed Broccoli & Greens',
    art: 'ph-carrot',
    defaultGrams: 150,
    kcalPer100: 35,
    pPer100: 2.8,
    cPer100: 7,
    fPer100: 0.4
  },
  {
    keywords: ['bread', 'sourdough', 'toast'],
    name: 'Artisan Sourdough Slice',
    art: 'ph-bread',
    defaultGrams: 65,
    kcalPer100: 249,
    pPer100: 8.9,
    cPer100: 47.7,
    fPer100: 1.2
  },
  {
    keywords: ['coffee', 'latte', 'espresso'],
    name: 'Iced Cold Brew & Oat Milk',
    art: 'ph-coffee',
    defaultGrams: 350,
    kcalPer100: 19,
    pPer100: 0.4,
    cPer100: 2.6,
    fPer100: 0.6
  },
  {
    keywords: ['steak', 'beef', 'sirloin'],
    name: 'Lean Sirloin Steak',
    art: 'ph-fork-knife',
    defaultGrams: 180,
    kcalPer100: 201,
    pPer100: 27,
    cPer100: 0,
    fPer100: 9.8
  }
];

interface DbFoodRow {
  name: string;
  art: string;
  serving_grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

function unitToGrams(qty: number, unit: string | undefined, defaultServingGrams: number): number {
  const u = (unit || '').toLowerCase();
  if (u === 'g' || u === 'gram' || u === 'grams' || u === 'ml') return Math.round(qty);
  if (u === 'kg') return Math.round(qty * 1000);
  if (u === 'oz') return Math.round(qty * 28.35);
  if (u === 'cup' || u === 'cups') return Math.round(qty * 180);
  if (u === 'scoop' || u === 'scoops') return Math.round(qty * 34);
  if (u === 'slice' || u === 'slices') return Math.round(qty * 55);
  if (u === 'egg' || u === 'eggs') return Math.round(qty * 55);
  return Math.round(qty * defaultServingGrams);
}

const ALLOWED_FOOD_ICONS = new Set([
  'ph-fish',
  'ph-egg-crack',
  'ph-avocado',
  'ph-grains',
  'ph-bread',
  'ph-carrot',
  'ph-coffee',
  'ph-bowl-food',
  'ph-fork-knife',
  'ph-ice-cream',
  'ph-brandy',
  'ph-cooking-pot',
  'ph-orange',
  'ph-pizza'
]);

function pickFoodIcon(name: string, suggested?: string): string {
  if (suggested && ALLOWED_FOOD_ICONS.has(suggested)) return suggested;
  const n = name.toLowerCase();
  if (/salmon|tuna|fish|shrimp|cod|sushi/.test(n)) return 'ph-fish';
  if (/egg|omelette/.test(n)) return 'ph-egg-crack';
  if (/avocado|guac/.test(n)) return 'ph-avocado';
  if (/oat|rice|quinoa|pasta|grain|cereal|banana|berry|berries|fruit/.test(n)) return 'ph-grains';
  if (/bread|toast|bagel|bun|wrap|sourdough/.test(n)) return 'ph-bread';
  if (/broccoli|salad|spinach|veg|carrot|greens|cucumber|tomato/.test(n)) return 'ph-carrot';
  if (/coffee|latte|espresso|tea|matcha/.test(n)) return 'ph-coffee';
  if (/yogurt|skyr|ice cream|milk|smoothie/.test(n)) return 'ph-ice-cream';
  if (/shake|protein|whey/.test(n)) return 'ph-brandy';
  if (/pizza/.test(n)) return 'ph-pizza';
  if (/chicken|beef|steak|turkey|pork|meat|burger/.test(n)) return 'ph-fork-knife';
  return 'ph-bowl-food';
}

function parseNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

async function callGeminiRequest(
  payload: Record<string, unknown>,
  label: string
): Promise<{ text: string; model: string } | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.warn(`[Gemini:${label}] GEMINI_API_KEY is not set in environment`);
    return null;
  }

  const preferred = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const candidates = Array.from(
    new Set([preferred, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-2.5-flash'])
  );

  for (const model of candidates) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const bodyPayload: Record<string, unknown> = { ...payload };
    // Disable thinking tokens on 2.5 models so output is fast and never truncated
    if (model.startsWith('gemini-2.5')) {
      const genCfg = ((bodyPayload.generationConfig as Record<string, unknown>) || {});
      bodyPayload.generationConfig = {
        ...genCfg,
        thinkingConfig: { thinkingBudget: 0 }
      };
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify(bodyPayload)
      });

      if (!res.ok) {
        const errText = (await res.text().catch(() => '')).slice(0, 260);
        console.error(`[Gemini:${label}] model=${model} status=${res.status} body=${errText}`);
        if (res.status === 404) continue;
        return null;
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts
        ?.map(p => p.text || '')
        .join('')
        .trim();
      if (text) {
        return { text, model };
      }
      console.warn(`[Gemini:${label}] model=${model} returned empty text`);
    } catch (err) {
      console.error(`[Gemini:${label}] model=${model} error=${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return null;
}

async function callGeminiJson(
  parts: Array<Record<string, unknown>>,
  label = 'json'
): Promise<unknown | null> {
  const result = await callGeminiRequest(
    {
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json'
      }
    },
    label
  );
  if (!result?.text) return null;
  try {
    const cleaned = result.text.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();
    return JSON.parse(cleaned);
  } catch (err) {
    console.error(`[Gemini:${label}] JSON parse failed:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function parseNaturalMealDescription(
  prompt: string,
  db: DbAdapter
): Promise<ParsedMealItem[]> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) return [];

  // 1. Try Gemini Flash for accurate natural-language nutrition breakdown
  const geminiResult = await callGeminiJson(
    [
      {
        text: `Parse this meal or recipe description into individual food items with accurate nutrition estimates.
Return ONLY a JSON array of objects with these exact keys:
- name (string, short clear food name)
- grams (number, estimated weight in grams for the stated portion)
- kcal (number, total calories for that portion)
- p (number, protein grams for that portion, 1 decimal)
- c (number, carbs grams for that portion, 1 decimal)
- f (number, fat grams for that portion, 1 decimal)

Meal description: "${cleanPrompt}"`
      }
    ],
    'nlp'
  );

  if (Array.isArray(geminiResult) && geminiResult.length > 0) {
    const normalized: ParsedMealItem[] = geminiResult
      .slice(0, 12)
      .map((entry: Record<string, unknown>) => {
        const name = String(entry?.name || '').trim().slice(0, 80);
        if (!name) return null;
        return {
          name,
          art: pickFoodIcon(name),
          grams: Math.max(1, Math.round(parseNum(entry.grams, 100))),
          kcal: Math.round(parseNum(entry.kcal, 0)),
          p: Math.round(parseNum(entry.p, 0) * 10) / 10,
          c: Math.round(parseNum(entry.c, 0) * 10) / 10,
          f: Math.round(parseNum(entry.f, 0) * 10) / 10
        };
      })
      .filter((x): x is ParsedMealItem => x !== null);

    if (normalized.length > 0) return normalized;
  }

  // 2. Local DB / preset fallback when GEMINI_API_KEY is unset or unavailable
  const dbFoods = await db.query<DbFoodRow>(
    'SELECT name, art, serving_grams, kcal, protein, carbs, fat FROM foods'
  );

  const segments = cleanPrompt
    .split(/(?:,|\band\b|\+|&|\n)+/i)
    .map(s => s.trim())
    .filter(Boolean);

  const results: ParsedMealItem[] = [];

  for (const segment of segments) {
    const qtyMatch = segment.match(
      /^(\d+(?:\.\d+)?)\s*(grams?|g|kg|ml|oz|cups?|scoops?|slices?)?\b\s*(?:of\s+)?(.*)$/i
    );

    const qty = qtyMatch ? parseFloat(qtyMatch[1]) : 1;
    const unit = qtyMatch?.[2];
    const foodPhrase = (qtyMatch ? qtyMatch[3] : segment).toLowerCase().trim();

    if (!foodPhrase) continue;

    // 1. Try matching curated preset keywords first for accurate culinary parsing
    const preset = NUTRITION_PRESETS.find(p =>
      p.keywords.some(kw => foodPhrase.includes(kw))
    );

    if (preset) {
      const isEggWord = /\beggs?\b/i.test(foodPhrase) && !unit;
      const grams = isEggWord
        ? Math.round(qty * 55)
        : unit
          ? unitToGrams(qty, unit, preset.defaultGrams)
          : qty > 15
            ? Math.round(qty)
            : Math.round(qty * preset.defaultGrams);

      const factor = grams / 100;
      results.push({
        name: preset.name,
        art: preset.art,
        grams,
        kcal: Math.round(preset.kcalPer100 * factor),
        p: Math.round(preset.pPer100 * factor * 10) / 10,
        c: Math.round(preset.cPer100 * factor * 10) / 10,
        f: Math.round(preset.fPer100 * factor * 10) / 10
      });
      continue;
    }

    // 2. Try matching foods table in DB by word overlap
    const words = foodPhrase.split(/\s+/).filter(w => w.length > 2);
    let bestFood: DbFoodRow | null = null;
    let bestScore = 0;

    for (const row of dbFoods) {
      const lowerName = row.name.toLowerCase();
      let score = 0;
      for (const w of words) {
        if (lowerName.includes(w)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestFood = row;
      }
    }

    if (bestFood && bestScore > 0) {
      const grams = unit
        ? unitToGrams(qty, unit, bestFood.serving_grams || 100)
        : qty > 15
          ? Math.round(qty)
          : Math.round(qty * (bestFood.serving_grams || 100));
      const ratio = grams / (bestFood.serving_grams || 100);
      results.push({
        name: bestFood.name,
        art: bestFood.art,
        grams,
        kcal: Math.round(bestFood.kcal * ratio),
        p: Math.round(bestFood.protein * ratio * 10) / 10,
        c: Math.round(bestFood.carbs * ratio * 10) / 10,
        f: Math.round(bestFood.fat * ratio * 10) / 10
      });
      continue;
    }

    // 3. Fallback generic whole food estimate
    const grams = unit ? unitToGrams(qty, unit, 150) : qty > 15 ? Math.round(qty) : Math.round(qty * 150);
    const titleName = foodPhrase.replace(/\b\w/g, ch => ch.toUpperCase());
    results.push({
      name: titleName,
      art: 'ph-bowl-food',
      grams,
      kcal: Math.round(grams * 1.45),
      p: Math.round(grams * 0.12),
      c: Math.round(grams * 0.14),
      f: Math.round(grams * 0.04)
    });
  }

  return results;
}

export async function analyzeMealVision(input: {
  imageBase64?: string;
  filename?: string;
  preset?: string;
  hint?: string;
}): Promise<{ model: string; items: VisionDetectedItem[] }> {
  // 1. Try Gemini Vision when a real image data URL + GEMINI_API_KEY are available
  if (input.imageBase64 && input.imageBase64.startsWith('data:image/')) {
    const match = input.imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (match) {
      const mimeType = match[1];
      const base64Data = match[2];
      const modelName = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
      const userHintLine = input.hint?.trim()
        ? `\nUser note / correction (prioritize this!): "${input.hint.trim()}"`
        : '';
      const geminiResult = await callGeminiJson(
        [
          {
            text: `Identify the visible food items in this meal photo and estimate realistic portion weights and nutrition per 100g.${userHintLine}
Return ONLY a JSON array of objects with these exact keys:
- name (string, clear food item name)
- confidence (integer 50-99)
- grams (integer, estimated serving weight in grams on the plate)
- kcalPer100 (number)
- pPer100 (number)
- cPer100 (number)
- fPer100 (number)`
          },
          {
            inlineData: {
              mimeType,
              data: base64Data
            }
          }
        ],
        'vision'
      );

      if (Array.isArray(geminiResult) && geminiResult.length > 0) {
        const items: VisionDetectedItem[] = geminiResult
          .slice(0, 10)
          .map((entry: Record<string, unknown>, idx: number) => {
            const name = String(entry?.name || '').trim().slice(0, 80);
            if (!name) return null;
            return {
              id: `gem_${idx + 1}`,
              name,
              art: pickFoodIcon(name),
              confidence: Math.min(99, Math.max(50, Math.round(parseNum(entry.confidence, 85)))),
              grams: Math.max(10, Math.round(parseNum(entry.grams, 100))),
              kcalPer100: Math.round(parseNum(entry.kcalPer100, 120)),
              pPer100: Math.round(parseNum(entry.pPer100, 8) * 10) / 10,
              cPer100: Math.round(parseNum(entry.cPer100, 10) * 10) / 10,
              fPer100: Math.round(parseNum(entry.fPer100, 4) * 10) / 10,
              selected: true
            };
          })
          .filter((x): x is VisionDetectedItem => x !== null);

        if (items.length > 0) {
          return { model: `Gemini (${modelName})`, items };
        }
      }
    }
  }

  // 2. Fallback when GEMINI_API_KEY is unset or unavailable
  const hint = `${input.preset || ''} ${input.filename || ''}`.toLowerCase();

  if (hint.includes('chicken') || hint.includes('power') || hint.includes('bowl')) {
    return {
      model: 'KRYO Vision Depth v2.4',
      items: [
        { id: 'ai1', name: 'Chicken Breast, Grilled', art: 'ph-fork-knife', confidence: 97, grams: 180, kcalPer100: 165, pPer100: 31.0, cPer100: 0.0, fPer100: 3.6, selected: true },
        { id: 'ai2', name: 'Steamed Jasmine Rice', art: 'ph-bowl-food', confidence: 95, grams: 160, kcalPer100: 130, pPer100: 2.7, cPer100: 28.2, fPer100: 0.3, selected: true },
        { id: 'ai3', name: 'Steamed Broccoli & Greens', art: 'ph-carrot', confidence: 93, grams: 120, kcalPer100: 35, pPer100: 2.8, cPer100: 7.0, fPer100: 0.4, selected: true }
      ]
    };
  }

  if (hint.includes('breakfast') || hint.includes('egg') || hint.includes('toast')) {
    return {
      model: 'KRYO Vision Depth v2.4',
      items: [
        { id: 'ai1', name: 'Sunny-Side Eggs', art: 'ph-egg-crack', confidence: 98, grams: 120, kcalPer100: 155, pPer100: 13.0, cPer100: 1.1, fPer100: 11.0, selected: true },
        { id: 'ai2', name: 'Hass Avocado Halves', art: 'ph-avocado', confidence: 96, grams: 75, kcalPer100: 160, pPer100: 2.0, cPer100: 8.5, fPer100: 14.7, selected: true },
        { id: 'ai3', name: 'Artisan Sourdough Slice', art: 'ph-bread', confidence: 94, grams: 65, kcalPer100: 249, pPer100: 8.9, cPer100: 47.7, fPer100: 1.2, selected: true }
      ]
    };
  }

  // Default signature KRYO plate from spec
  return {
    model: 'KRYO Vision Depth v2.4',
    items: [
      { id: 'ai1', name: 'Grilled Atlantic Salmon', art: 'ph-fish', confidence: 98, grams: 185, kcalPer100: 208, pPer100: 22.1, cPer100: 0.0, fPer100: 12.4, selected: true },
      { id: 'ai2', name: 'Hass Avocado Halves', art: 'ph-avocado', confidence: 96, grams: 80, kcalPer100: 160, pPer100: 2.0, cPer100: 8.5, fPer100: 14.7, selected: true },
      { id: 'ai3', name: 'Steamed Jasmine Rice', art: 'ph-bowl-food', confidence: 94, grams: 150, kcalPer100: 130, pPer100: 2.7, cPer100: 28.2, fPer100: 0.3, selected: true }
    ]
  };
}

export interface NutritionLabelResult {
  found: boolean;
  model: string;
  brand: string;
  name: string;
  servingSize: string;
  servingGrams: number;
  kcal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  sugar: number;
  sodium: number;
}

export async function analyzeNutritionLabel(input: {
  imageBase64?: string;
}): Promise<NutritionLabelResult> {
  const empty: NutritionLabelResult = {
    found: false,
    model: 'manual',
    brand: '',
    name: '',
    servingSize: '100g',
    servingGrams: 100,
    kcal: 0,
    p: 0,
    c: 0,
    f: 0,
    fiber: 0,
    sugar: 0,
    sodium: 0
  };

  if (!input.imageBase64 || !input.imageBase64.startsWith('data:image/')) {
    return empty;
  }
  const match = input.imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return empty;

  const mimeType = match[1];
  const base64Data = match[2];
  const modelName = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();

  const geminiResult = await callGeminiJson(
    [
      {
        text: `Read this food package or nutrition facts label photo (it may be in Georgian, English, Russian, or any other language).
Extract the product details and nutrition facts (prefer per 100g if available, otherwise per stated serving).
Return ONLY a JSON object with these exact keys:
- brand (string, brand name if visible, else empty string)
- name (string, clear product name if visible, keep original language or English)
- servingSize (string, e.g. "100g" or "40g bar")
- servingGrams (number, numeric grams matching servingSize, default 100)
- kcal (number, calories kcal for that servingSize)
- p (number, protein grams)
- c (number, carbs grams)
- f (number, fat grams)
- fiber (number, fiber grams, 0 if not listed)
- sugar (number, sugar grams, 0 if not listed)
- sodium (number, sodium in mg, 0 if not listed)`
      },
      {
        inlineData: {
          mimeType,
          data: base64Data
        }
      }
    ],
    'label'
  );

  if (geminiResult && typeof geminiResult === 'object' && !Array.isArray(geminiResult)) {
    const obj = geminiResult as Record<string, unknown>;
    const kcal = Math.round(parseNum(obj.kcal, 0));
    const servingGrams = Math.max(1, Math.round(parseNum(obj.servingGrams, 100)));
    return {
      found: true,
      model: `Gemini (${modelName})`,
      brand: String(obj.brand || '').trim().slice(0, 60),
      name: String(obj.name || '').trim().slice(0, 120),
      servingSize: String(obj.servingSize || `${servingGrams}g`).trim().slice(0, 40),
      servingGrams,
      kcal,
      p: Math.round(parseNum(obj.p, 0) * 10) / 10,
      c: Math.round(parseNum(obj.c, 0) * 10) / 10,
      f: Math.round(parseNum(obj.f, 0) * 10) / 10,
      fiber: Math.round(parseNum(obj.fiber, 0) * 10) / 10,
      sugar: Math.round(parseNum(obj.sugar, 0) * 10) / 10,
      sodium: Math.round(parseNum(obj.sodium, 0))
    };
  }

  return empty;
}

export async function generateCoachReply(
  userText: string,
  remaining: { kcal: number; protein: number; carbs: number; fat: number },
  db: DbAdapter,
  options?: {
    aiName?: string;
    style?: string;
    memory?: string;
    userProfile?: {
      name?: string;
      age?: number;
      heightCm?: number;
      weightKg?: number;
      targetWeightKg?: number;
      activityLevel?: string;
      goalStrategy?: string;
      targetKcal?: number;
    };
    history?: Array<{ role: string; text: string }>;
  }
): Promise<string> {
  if (process.env.GEMINI_API_KEY?.trim()) {
    const aiName = options?.aiName?.trim() || 'Nutricio AI';
    const isGoggins = options?.style === 'Goggins';
    const memoryLine = options?.memory?.trim()
      ? `Remember these user preferences/restrictions: ${options.memory.trim()}.`
      : '';

    const activeModel = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
    const p = options?.userProfile;
    const profileLine = p
      ? `User profile: ${p.name || 'User'}, age ${p.age ?? 'N/A'}, height ${p.heightCm ?? 'N/A'}cm, current weight ${p.weightKg ?? 'N/A'}kg, goal weight ${p.targetWeightKg ?? 'N/A'}kg, activity "${p.activityLevel || 'N/A'}", goal "${p.goalStrategy || 'N/A'}", daily calorie target ${p.targetKcal ?? 'N/A'} kcal.`
      : '';
    const systemPrompt = [
      `You are ${aiName}, a smart, natural, genuinely helpful assistant and nutrition coach inside the Nutricio app (powered by Google Gemini, model ${activeModel}).`,
      isGoggins
        ? 'Tone: Intense, no-excuses, tough-love David Goggins coaching style — sharp and motivating, while still directly answering what the user actually asked. Keep it safe and respectful.'
        : 'Tone: Natural, warm, direct, and conversational like a real smart assistant — not robotic, not scripted, and never salesy.',
      profileLine,
      `Context (only mention if relevant to the user's question): Today the user has ${remaining.kcal} kcal, ${remaining.protein}g protein, ${remaining.carbs}g carbs, and ${remaining.fat}g fat remaining.`,
      memoryLine,
      'IMPORTANT: Answer what the user actually asked directly. If they just say "hello" or "test", respond briefly and naturally without listing their macros or pushing a meal unless they ask. If they ask what model you are, answer honestly. If they ask about food, workouts, or meals, use their remaining macros to give tailored, practical advice. Keep replies concise (1-4 short sentences unless they ask for detail). Avoid markdown headers.'
    ]
      .filter(Boolean)
      .join(' ');

    const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];
    for (const msg of (options?.history || []).slice(-10)) {
      if (!msg.text?.trim()) continue;
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.text.slice(0, 800) }]
      });
    }
    contents.push({ role: 'user', parts: [{ text: userText.slice(0, 1000) }] });

    const geminiResult = await callGeminiRequest(
      {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: isGoggins ? 0.8 : 0.6,
          maxOutputTokens: 512
        }
      },
      'coach'
    );
    if (geminiResult?.text) return geminiResult.text;
  }

  const lower = userText.toLowerCase();
  const foods = await db.query<{ name: string; kcal: number; protein: number; carbs: number; fiber: number; serving: string }>(
    'SELECT name, kcal, protein, carbs, fiber, serving FROM foods WHERE verified = 1 ORDER BY protein DESC LIMIT 8'
  );

  if (lower.includes('fiber')) {
    return `To boost daily fiber while staying within your ${remaining.kcal} kcal budget, add 100g Hass Avocado (6.7g fiber, 160 kcal) or 150g Steamed Broccoli & Greens (4.9g fiber, 52 kcal) from the Verified DB.`;
  }

  if (lower.includes('workout') || lower.includes('carb') || lower.includes('pre-workout')) {
    return `With ${remaining.carbs}g carbs remaining today, Rolled Oats & Sliced Banana (380 kcal, 64g Carbs, 14g Protein) or 150g Steamed Jasmine Rice (195 kcal, 42.3g Carbs) gives clean glycogen support 60–90 minutes before training.`;
  }

  if (lower.includes('dinner') || lower.includes('protein') || lower.includes('meal') || lower.includes('eat')) {
    const top1 = foods[0];
    const top2 = foods[1];
    return `You have ${remaining.kcal} kcal and ${remaining.protein}g protein left today. Top Verified DB picks: ${top1?.serving || '150g'} ${top1?.name || 'Chicken Breast, Skinless, Grilled'} (${top1?.kcal || 248} kcal, ${top1?.protein || 46.5}g Protein) or ${top2?.serving || '150g'} ${top2?.name || 'Atlantic Salmon Fillet, Baked'} (${top2?.kcal || 309} kcal, ${top2?.protein || 33.1}g Protein).`;
  }

  return `Live telemetry check: you have ${remaining.kcal} kcal, ${remaining.protein}g Protein, ${remaining.carbs}g Carbs, and ${remaining.fat}g Fat remaining today. Ask me for high-protein dinner picks, pre-workout carbs, or fiber-dense foods from the Verified DB.`;
}
