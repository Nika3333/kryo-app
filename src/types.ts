export type ScreenId =
  | 'dashboard'
  | 'search'
  | 'add-meal'
  | 'ai-photo'
  | 'barcode'
  | 'quick-add'
  | 'custom-meal'
  | 'analytics'
  | 'profile'
  | 'ai-coach';

export interface MealLog {
  id: string;
  logDate?: string;
  time: string;
  mealType: string;
  name: string;
  art: string;
  source: string;
  grams: number;
  kcal: number;
  p: number;
  c: number;
  f: number;
}

export interface FoodItem {
  id: string;
  name: string;
  art: string;
  brand: string;
  category: string;
  serving: string;
  servingGrams: number;
  kcal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  potassium: number;
  iron: number;
  verified: boolean;
  upc?: string | null;
  nutriGrade?: string;
  sugar?: number;
  sodium?: number;
}

export interface WeeklyDaySummary {
  date: string;
  kcal: number;
  targetKcal: number;
  pct: number;
  mealCount: number;
}

export interface DailyLogsResponse {
  date: string;
  targets: {
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    tdee: number;
  };
  totals: {
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
  };
  remaining: {
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
  };
  meals: MealLog[];
  recommended: FoodItem[];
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

export interface BarcodeProduct {
  upc: string;
  brand: string;
  name: string;
  art: string;
  servingSize: string;
  servingGrams: number;
  nutriGrade: string;
  kcal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  sugar: number;
  sodium: number;
}

export interface ParsedNaturalItem {
  name: string;
  art: string;
  grams: number;
  kcal: number;
  p: number;
  c: number;
  f: number;
}

export interface ExpenditureAnalytics {
  range: string;
  goal: string;
  tdeeKcal: number;
  tdeeDelta: number;
  recommendedDailyKcal: number;
  trendWeightKg: number;
  scaleWeightKg: number;
  weightDeltaKg: number;
  weeklyBars: Array<{ day: string; date: string; val: number; pct: number }>;
  checkIn: {
    date: string;
    deltaKcal: number;
    carbsDeltaGrams: number;
    message: string;
  };
}

export interface OAuthProviderInfo {
  id: 'google' | 'apple' | 'github' | 'microsoft';
  name: string;
  configured: boolean;
  envKeys: [string, string];
}

export interface UserProfile {
  id: string;
  name: string;
  handle: string;
  email?: string | null;
  birthDate?: string | null;
  onboardingDone?: boolean;
  avatarUrl?: string | null;
  age: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  activityLevel: string;
  goalStrategy: string;
  units: string;
  appleHealthSync: boolean;
  targetKcal: number;
  targetProtein: number;
  targetCarbs: number;
  targetFat: number;
  tdeeKcal: number;
  updatedAt?: string;
}

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  created_at?: string;
}
