import { BarChart3, Home, Plus, Search, User } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { kryoApi } from './api/client';
import { AddMealHubScreen } from './components/AddMealHubScreen';
import { AICoachScreen } from './components/AICoachScreen';
import { AIPhotoScreen } from './components/AIPhotoScreen';
import { BarcodeScreen } from './components/BarcodeScreen';
import { HomeScreen } from './components/HomeScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { QuickAddCustomScreen } from './components/QuickAddCustomScreen';
import { SearchScreen } from './components/SearchScreen';
import { StatisticsScreen } from './components/StatisticsScreen';
import type {
  BarcodeProduct,
  DailyLogsResponse,
  FoodItem,
  ParsedNaturalItem,
  ScreenId,
  UserProfile,
  VisionDetectedItem,
  WeeklyDaySummary
} from './types';

const ADD_MEAL_SUBSCREENS: ScreenId[] = [
  'add-meal',
  'ai-photo',
  'barcode',
  'quick-add',
  'custom-meal'
];

const DEFAULT_DAILY: DailyLogsResponse = {
  date: new Date().toISOString().slice(0, 10),
  targets: { kcal: 2050, protein: 185, carbs: 200, fat: 56, tdee: 2540 },
  totals: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  remaining: { kcal: 2050, protein: 185, carbs: 200, fat: 56 },
  meals: [],
  recommended: []
};

const DEFAULT_PROFILE: UserProfile = {
  id: 'user_alex',
  name: 'Alex Mercer',
  handle: '@alexmercer',
  age: 28,
  heightCm: 181,
  weightKg: 78.4,
  targetWeightKg: 75.0,
  activityLevel: 'Moderately Active (4-5x/wk)',
  goalStrategy: 'Cut (-0.5 kg/wk)',
  units: 'Metric (kg / g)',
  appleHealthSync: true,
  targetKcal: 2050,
  targetProtein: 185,
  targetCarbs: 200,
  targetFat: 56,
  tdeeKcal: 2540
};

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<ScreenId>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>(DEFAULT_DAILY.date);
  const [daily, setDaily] = useState<DailyLogsResponse>(DEFAULT_DAILY);
  const [weekDays, setWeekDays] = useState<WeeklyDaySummary[]>([]);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2400);
  }, []);

  const refreshData = useCallback(async (dateOverride?: string) => {
    const targetDate = dateOverride || selectedDate;
    const [dailyData, weekData, profileData] = await Promise.all([
      kryoApi.getDailyLogs(targetDate),
      kryoApi.getWeeklyLogs(todayStr, 7),
      kryoApi.getUserProfile()
    ]);
    setDaily(dailyData);
    setWeekDays(weekData.days);
    setProfile(profileData);
  }, [selectedDate, todayStr]);

  useEffect(() => {
    refreshData(selectedDate).catch(err => {
      console.error('Failed to initialize KRYO data:', err);
      showToast('Could not reach API server');
    });
  }, [selectedDate, refreshData, showToast]);

  const handleSelectDate = (date: string) => {
    setSelectedDate(date);
  };

  const refreshWeekStrip = useCallback(() => {
    kryoApi
      .getWeeklyLogs(todayStr, 7)
      .then(res => setWeekDays(res.days))
      .catch(() => {});
  }, [todayStr]);

  const handleQuickLogFood = async (food: FoodItem, ratio = 1) => {
    try {
      const updated = await kryoApi.logMeal({
        logDate: selectedDate,
        name: food.name,
        art: food.art,
        source: food.verified ? 'VERIFIED DB' : 'CUSTOM',
        mealType: 'Meal',
        grams: Math.round((food.servingGrams || 100) * ratio),
        kcal: Math.round(food.kcal * ratio),
        p: Math.round(food.p * ratio * 10) / 10,
        c: Math.round(food.c * ratio * 10) / 10,
        f: Math.round(food.f * ratio * 10) / 10
      });
      setDaily(updated);
      refreshWeekStrip();
      showToast(`Logged ${food.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log meal');
    }
  };

  const handleDeleteMeal = async (id: string) => {
    try {
      const updated = await kryoApi.deleteMeal(id, selectedDate);
      setDaily(updated);
      refreshWeekStrip();
      showToast('Removed meal entry');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove meal');
    }
  };

  const handleLogVisionMeal = async (items: VisionDetectedItem[]) => {
    if (items.length === 0) return;
    try {
      const totalGrams = items.reduce((s, i) => s + i.grams, 0);
      const totalKcal = items.reduce((s, i) => s + Math.round((i.grams / 100) * i.kcalPer100), 0);
      const totalP = Math.round(items.reduce((s, i) => s + (i.grams / 100) * i.pPer100, 0));
      const totalC = Math.round(items.reduce((s, i) => s + (i.grams / 100) * i.cPer100, 0));
      const totalF = Math.round(items.reduce((s, i) => s + (i.grams / 100) * i.fPer100, 0));

      const updated = await kryoApi.logMeal({
        logDate: selectedDate,
        name: items.map(c => c.name.split(',')[0].split(' ').slice(-1)[0]).join(' + ') + ' Plate',
        art: items[0].art || 'ph-fish',
        source: 'AI VISION',
        mealType: 'Dinner',
        grams: totalGrams,
        kcal: totalKcal,
        p: totalP,
        c: totalC,
        f: totalF
      });
      setDaily(updated);
      refreshWeekStrip();
      setCurrentScreen('dashboard');
      showToast(`Logged AI plate (${totalKcal} kcal)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log vision meal');
    }
  };

  const handleLogBarcode = async (product: BarcodeProduct, multiplier: number) => {
    try {
      const kcal = Math.round(product.kcal * multiplier);
      const updated = await kryoApi.logMeal({
        logDate: selectedDate,
        name: `${product.name} (${multiplier}x)`,
        art: product.art || 'ph-package',
        source: 'BARCODE',
        mealType: 'Snack',
        grams: Math.round((product.servingGrams || 170) * multiplier),
        kcal,
        p: Math.round(product.p * multiplier * 10) / 10,
        c: Math.round(product.c * multiplier * 10) / 10,
        f: Math.round(product.f * multiplier * 10) / 10
      });
      setDaily(updated);
      refreshWeekStrip();
      setCurrentScreen('dashboard');
      showToast(`Added ${product.name} (${kcal} kcal)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log barcode product');
    }
  };

  const handleLogParsedMeal = async (
    items: ParsedNaturalItem[],
    label: string,
    source: string
  ) => {
    try {
      const totalGrams = items.reduce((s, i) => s + i.grams, 0);
      const totalKcal = items.reduce((s, i) => s + i.kcal, 0);
      const totalP = Math.round(items.reduce((s, i) => s + i.p, 0) * 10) / 10;
      const totalC = Math.round(items.reduce((s, i) => s + i.c, 0) * 10) / 10;
      const totalF = Math.round(items.reduce((s, i) => s + i.f, 0) * 10) / 10;

      const updated = await kryoApi.logMeal({
        logDate: selectedDate,
        name: label,
        art: items[0]?.art || 'ph-fork-knife',
        source,
        mealType: 'Dinner',
        grams: totalGrams,
        kcal: totalKcal,
        p: totalP,
        c: totalC,
        f: totalF
      });
      setDaily(updated);
      refreshWeekStrip();
      setCurrentScreen('dashboard');
      showToast(`Logged ${label} (${totalKcal} kcal)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log meal');
    }
  };

  const handleSaveAndLogCustomMeal = async (name: string, items: ParsedNaturalItem[]) => {
    try {
      await kryoApi.saveCustomMeal({ name, art: 'ph-cooking-pot', items });
      await handleLogParsedMeal(items, name, 'CUSTOM MEAL');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save custom meal');
    }
  };

  const handleQuickLogStaple = async (staple: {
    name: string;
    art: string;
    kcal: number;
    p: number;
    c: number;
    f: number;
  }) => {
    try {
      const updated = await kryoApi.logMeal({
        logDate: selectedDate,
        name: staple.name,
        art: staple.art,
        source: 'STAPLE',
        mealType: 'Snack',
        grams: 260,
        kcal: staple.kcal,
        p: staple.p,
        c: staple.c,
        f: staple.f
      });
      setDaily(updated);
      refreshWeekStrip();
      setCurrentScreen('dashboard');
      showToast(`Logged ${staple.name} (${staple.kcal} kcal)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log staple');
    }
  };

  return (
    <div className="min-h-full flex flex-col bg-frost text-obsidian">
      {/* Main Mobile / Web Viewport */}
      <main className="flex-1 flex flex-col items-center justify-center md:py-6">
        <div className="fixed inset-0 md:relative w-full md:h-[820px] md:max-w-[412px] bg-frost md:rounded-[32px] md:border-[1.5px] md:border-slate-200 md:shadow-2xl overflow-hidden flex flex-col pt-[env(safe-area-inset-top)]">
          {/* Active Screen Viewport */}
          <div className="flex-1 overflow-y-auto phone-scroll bg-frost relative">
            {currentScreen === 'dashboard' && (
              <HomeScreen
                daily={daily}
                weekDays={weekDays}
                onNavigate={setCurrentScreen}
                onQuickLogFood={f => handleQuickLogFood(f, 1)}
                onDeleteMeal={handleDeleteMeal}
                onSelectDate={handleSelectDate}
              />
            )}
            {currentScreen === 'search' && (
              <SearchScreen onLogFood={handleQuickLogFood} onToast={showToast} />
            )}
            {currentScreen === 'add-meal' && (
              <AddMealHubScreen
                onNavigate={setCurrentScreen}
                onQuickLogFood={f => handleQuickLogFood(f, 1)}
              />
            )}
            {currentScreen === 'ai-photo' && (
              <AIPhotoScreen
                onNavigate={setCurrentScreen}
                onLogVisionMeal={handleLogVisionMeal}
              />
            )}
            {currentScreen === 'barcode' && (
              <BarcodeScreen
                onNavigate={setCurrentScreen}
                onLogBarcode={handleLogBarcode}
              />
            )}
            {(currentScreen === 'quick-add' || currentScreen === 'custom-meal') && (
              <QuickAddCustomScreen
                initialFocus={currentScreen === 'custom-meal' ? 'custom' : 'ai'}
                onNavigate={setCurrentScreen}
                onLogParsedMeal={handleLogParsedMeal}
                onSaveAndLogCustomMeal={handleSaveAndLogCustomMeal}
                onQuickLogStaple={handleQuickLogStaple}
              />
            )}
            {currentScreen === 'analytics' && (
              <StatisticsScreen
                profile={profile}
                onApplyCheckInSuccess={() => refreshData(selectedDate)}
                onProfileUpdated={setProfile}
                onToast={showToast}
              />
            )}
            {currentScreen === 'profile' && (
              <ProfileScreen
                profile={profile}
                onProfileUpdated={updated => {
                  setProfile(updated);
                  refreshData(selectedDate).catch(() => {});
                }}
                onToast={showToast}
              />
            )}
            {currentScreen === 'ai-coach' && (
              <AICoachScreen
                remaining={daily.remaining}
                date={selectedDate}
                onNavigate={setCurrentScreen}
              />
            )}
            <div className="h-24 shrink-0" aria-hidden="true" />
          </div>

          {/* Seamless Navbar Matching Phone Navigation Bar Color (#F4F7FA) */}
          <nav className="absolute bottom-0 left-0 right-0 bg-frost/95 backdrop-blur-xl px-2 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] z-30">
            <div className="grid grid-cols-5 items-center">
              <button
                onClick={() => setCurrentScreen('dashboard')}
                className={`flex flex-col items-center justify-center gap-1 py-1 ${
                  currentScreen === 'dashboard' || currentScreen === 'ai-coach'
                    ? 'text-cobalt font-extrabold'
                    : 'text-slate-400 hover:text-obsidian font-semibold'
                }`}
              >
                <Home className="w-5 h-5 stroke-[2]" />
                <span className="text-[10px]">Home</span>
              </button>

              <button
                onClick={() => setCurrentScreen('search')}
                className={`flex flex-col items-center justify-center gap-1 py-1 ${
                  currentScreen === 'search'
                    ? 'text-cobalt font-extrabold'
                    : 'text-slate-400 hover:text-obsidian font-semibold'
                }`}
              >
                <Search className="w-5 h-5 stroke-[2]" />
                <span className="text-[10px]">Search</span>
              </button>

              <button
                onClick={() => setCurrentScreen('add-meal')}
                className="flex flex-col items-center justify-center -mt-5"
              >
                <div className="w-13 h-13 p-3.5 rounded-2xl bg-gradient-to-br from-cobalt to-cobalt-ice text-white shadow-lg flex items-center justify-center border-[3px] border-frost">
                  <Plus className="w-5 h-5 stroke-[2.6]" />
                </div>
                <span
                  className={`text-[10px] font-extrabold mt-1 ${
                    ADD_MEAL_SUBSCREENS.includes(currentScreen)
                      ? 'text-cobalt'
                      : 'text-obsidian'
                  }`}
                >
                  Add Meal
                </span>
              </button>

              <button
                onClick={() => setCurrentScreen('analytics')}
                className={`flex flex-col items-center justify-center gap-1 py-1 ${
                  currentScreen === 'analytics'
                    ? 'text-cobalt font-extrabold'
                    : 'text-slate-400 hover:text-obsidian font-semibold'
                }`}
              >
                <BarChart3 className="w-5 h-5 stroke-[2]" />
                <span className="text-[10px]">Statistics</span>
              </button>

              <button
                onClick={() => setCurrentScreen('profile')}
                className={`flex flex-col items-center justify-center gap-1 py-1 ${
                  currentScreen === 'profile'
                    ? 'text-cobalt font-extrabold'
                    : 'text-slate-400 hover:text-obsidian font-semibold'
                }`}
              >
                <User className="w-5 h-5 stroke-[2]" />
                <span className="text-[10px]">Profile</span>
              </button>
            </div>
          </nav>

          {/* Synced Toast Notification */}
          <div
            className={`pointer-events-none transition-all duration-200 absolute bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-4 right-4 z-50 bg-obsidian text-white px-4 py-3.5 rounded-2xl shadow-xl border border-white/10 flex items-center justify-between text-xs font-semibold ${
              toastMsg ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-cobalt-ice shadow-[0_0_8px_#00C2FF]" />
              <span>{toastMsg || ''}</span>
            </div>
            <span className="font-mono text-cobalt-ice text-[11px]">SYNCED</span>
          </div>
        </div>
      </main>
    </div>
  );
}
