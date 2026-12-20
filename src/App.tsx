import { BarChart3, Home, Plus, Search, User } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { kryoApi } from './api/client';
import { AddMealHubScreen } from './components/AddMealHubScreen';
import { AICoachScreen } from './components/AICoachScreen';
import { AuthScreen } from './components/AuthScreen';
import { OnboardingFlow } from './components/OnboardingFlow';
import { HomeScreen } from './components/HomeScreen';
import { MealCaptureScreen, type CaptureMode } from './components/MealCaptureScreen';
import { ProfileScreen } from './components/ProfileScreen';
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
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [linkedProviders, setLinkedProviders] = useState<string[]>([]);
  const [hasPassword, setHasPassword] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [currentScreen, setCurrentScreen] = useState<ScreenId>('dashboard');
  const [addMealOpen, setAddMealOpen] = useState(false);
  const [searchAutoFocus, setSearchAutoFocus] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(DEFAULT_DAILY.date);
  const [daily, setDaily] = useState<DailyLogsResponse>(DEFAULT_DAILY);
  const [weekDays, setWeekDays] = useState<WeeklyDaySummary[]>([]);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
    }
  }, [currentScreen]);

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
    kryoApi
      .getMe()
      .then(res => {
        setProfile(res.user);
        setLinkedProviders(res.providers || []);
        setHasPassword(Boolean(res.hasPassword));
        setIsAuthenticated(true);
      })
      .catch(() => {
        setIsAuthenticated(false);
      })
      .finally(() => setAuthReady(true));
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    refreshData(selectedDate).catch(err => {
      console.error('Failed to initialize KRYO data:', err);
      showToast('Could not reach API server');
    });
  }, [isAuthenticated, selectedDate, refreshData, showToast]);

  const handleLogout = async () => {
    await kryoApi.logout().catch(() => {});
    setIsAuthenticated(false);
    setLinkedProviders([]);
    setShowOnboarding(false);
    setDaily(DEFAULT_DAILY);
    setWeekDays([]);
    setCurrentScreen('dashboard');
  };

  const handleDeleteAccount = async () => {
    await kryoApi.deleteAccount();
    setIsAuthenticated(false);
    setLinkedProviders([]);
    setShowOnboarding(false);
    setDaily(DEFAULT_DAILY);
    setWeekDays([]);
    setCurrentScreen('dashboard');
  };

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
      showToast(selectedDate === todayStr ? `Logged ${food.name}` : `Logged ${food.name} (${selectedDate})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log meal');
    }
  };

  const handleUpdateMeal = async (
    id: string,
    payload: { name: string; grams: number; kcal: number; p: number; c: number; f: number },
    date?: string
  ) => {
    try {
      const updated = await kryoApi.updateMeal(id, payload, date || selectedDate);
      setDaily(updated);
      refreshWeekStrip();
      showToast('Updated meal');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update meal');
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

  if (!authReady) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-frost gap-4">
        <div className="w-20 h-20 rounded-[26px] bg-gradient-to-br from-green-600 via-green-500 to-lime-400 text-white flex items-center justify-center shadow-[0_18px_38px_-14px_rgba(34,197,94,0.65)] ios-soft-pulse">
          <i className="ph-duotone ph-plant text-5xl" />
        </div>
        <div className="flex flex-col items-center gap-2">
          <span className="text-lg font-extrabold tracking-tight text-obsidian">Nutricio</span>
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-bounce [animation-delay:-0.2s]" />
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-bounce [animation-delay:-0.1s]" />
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-bounce" />
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <AuthScreen
        onAuthenticated={session => {
          setProfile(session.user);
          setLinkedProviders(session.providers || []);
          setHasPassword(Boolean(session.hasPassword));
          setShowOnboarding(!session.user.onboardingDone);
          setIsAuthenticated(true);
        }}
      />
    );
  }

  if (showOnboarding || !profile.onboardingDone) {
    return (
      <OnboardingFlow
        profile={profile}
        onComplete={updated => {
          setProfile(updated);
          setShowOnboarding(false);
          refreshData(selectedDate).catch(() => {});
          showToast('Your daily plan is ready');
        }}
      />
    );
  }

  const handleOpenSearch = () => {
    setAddMealOpen(false);
    setSearchAutoFocus(true);
    setCurrentScreen('search');
  };

  const handleNavigate = (screen: ScreenId) => {
    if (screen === 'add-meal') {
      setAddMealOpen(true);
      return;
    }
    setAddMealOpen(false);
    setCurrentScreen(screen);
  };

  const isCaptureScreen =
    currentScreen === 'ai-photo' ||
    currentScreen === 'barcode' ||
    currentScreen === 'quick-add' ||
    currentScreen === 'custom-meal';
  const captureMode: CaptureMode =
    currentScreen === 'barcode'
      ? 'barcode'
      : currentScreen === 'quick-add' || currentScreen === 'custom-meal'
        ? 'ai'
        : 'photo';

  const handleCaptureModeChange = (nextMode: CaptureMode) => {
    setCurrentScreen(
      nextMode === 'barcode' ? 'barcode' : nextMode === 'ai' ? 'quick-add' : 'ai-photo'
    );
  };

  return (
    <div className="min-h-full flex flex-col bg-frost text-obsidian">
      {/* Main Mobile / Web Viewport */}
      <main className="flex-1 flex flex-col items-center justify-center md:py-6">
        <div className="fixed inset-0 md:relative w-full md:h-[820px] md:max-w-[412px] bg-frost md:rounded-[32px] md:border-[1.5px] md:border-slate-200 md:shadow-2xl overflow-hidden flex flex-col pt-[env(safe-area-inset-top)]">
          {/* Active Screen Viewport */}
          <div
            ref={viewportRef}
            className={`flex-1 phone-scroll bg-frost relative ${
              isCaptureScreen ? 'overflow-hidden' : 'overflow-y-auto'
            }`}
          >
            <div
              key={
                currentScreen === 'ai-coach'
                  ? 'dashboard'
                  : isCaptureScreen
                    ? 'capture-hub'
                    : currentScreen
              }
              className={`page-transition ${isCaptureScreen ? 'h-full' : 'min-h-full'}`}
            >
            {(currentScreen === 'dashboard' || currentScreen === 'ai-coach') && (
              <HomeScreen
                daily={daily}
                weekDays={weekDays}
                onNavigate={handleNavigate}
                onQuickLogFood={f => handleQuickLogFood(f, 1)}
                onUpdateMeal={handleUpdateMeal}
                onDeleteMeal={handleDeleteMeal}
                onSelectDate={handleSelectDate}
                onOpenAddForDate={d => {
                  setSelectedDate(d);
                  setAddMealOpen(true);
                }}
              />
            )}
            {currentScreen === 'search' && (
              <SearchScreen
                autoFocusSearch={searchAutoFocus}
                onAutoFocusHandled={() => setSearchAutoFocus(false)}
                onLogFood={handleQuickLogFood}
                onToast={showToast}
              />
            )}
            {isCaptureScreen && (
              <MealCaptureScreen
                mode={captureMode}
                onModeChange={handleCaptureModeChange}
                onNavigate={handleNavigate}
                onOpenSearch={handleOpenSearch}
                onLogVisionMeal={handleLogVisionMeal}
                onLogBarcode={handleLogBarcode}
                onLogParsedMeal={handleLogParsedMeal}
                onSaveAndLogCustomMeal={handleSaveAndLogCustomMeal}
              />
            )}
            {currentScreen === 'analytics' && (
              <StatisticsScreen
                profile={profile}
                weekDays={weekDays}
                onApplyCheckInSuccess={() => refreshData(selectedDate)}
                onProfileUpdated={setProfile}
                onToast={showToast}
                onOpenAddForDate={d => {
                  setSelectedDate(d);
                  setAddMealOpen(true);
                }}
              />
            )}
            {currentScreen === 'profile' && (
              <ProfileScreen
                profile={profile}
                linkedProviders={linkedProviders}
                hasPassword={hasPassword}
                onProfileUpdated={updated => {
                  setProfile(updated);
                  refreshData(selectedDate).catch(() => {});
                }}
                onPasswordSet={() => setHasPassword(true)}
                onOpenOnboarding={() => setShowOnboarding(true)}
                onLogout={handleLogout}
                onDeleteAccount={handleDeleteAccount}
                onToast={showToast}
              />
            )}
            </div>
            {!isCaptureScreen && (
              <div className="h-[calc(6.25rem+env(safe-area-inset-bottom))] shrink-0" aria-hidden="true" />
            )}
          </div>

          {/* Floating iOS Glass Bubble AI Coach Overlay */}
          {currentScreen === 'ai-coach' && (
            <AICoachScreen
              remaining={daily.remaining}
              date={selectedDate}
              onNavigate={setCurrentScreen}
            />
          )}

          {/* Solid Safe-Area Footer Backdrop so phone nav bar never flashes wrong color */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 right-0 h-[env(safe-area-inset-bottom)] bg-frost z-20"
          />

          {/* Compact iOS Liquid Glass Floating Bubble Navbar */}
          {!isCaptureScreen && (
          <nav className="glass-bubble-nav absolute bottom-[max(0.7rem,env(safe-area-inset-bottom))] left-5 right-5 rounded-full px-1.5 py-1.5 z-30">
            <div className="grid grid-cols-5 items-center gap-0.5">
              <button
                onClick={() => setCurrentScreen('dashboard')}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full transition-all duration-200 active:scale-95 ${
                  currentScreen === 'dashboard' || currentScreen === 'ai-coach'
                    ? 'bg-cobalt/10 text-cobalt font-bold'
                    : 'text-slate-500 hover:text-obsidian font-medium'
                }`}
              >
                <Home className="w-[18px] h-[18px] stroke-[2.2]" />
                <span className="text-[9.5px] leading-none">Home</span>
              </button>

              <button
                onClick={() => setCurrentScreen('search')}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full transition-all duration-200 active:scale-95 ${
                  currentScreen === 'search'
                    ? 'bg-cobalt/10 text-cobalt font-bold'
                    : 'text-slate-500 hover:text-obsidian font-medium'
                }`}
              >
                <Search className="w-[18px] h-[18px] stroke-[2.2]" />
                <span className="text-[9.5px] leading-none">Search</span>
              </button>

              <button
                onClick={() => setAddMealOpen(true)}
                aria-label="Add Meal"
                className="flex items-center justify-center active:scale-90 transition-transform"
              >
                <div
                  className={`w-11 h-11 rounded-full bg-gradient-to-br from-cobalt to-cobalt-ice text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.65)] flex items-center justify-center ${
                    addMealOpen || ADD_MEAL_SUBSCREENS.includes(currentScreen) ? 'ring-2 ring-cobalt/35' : ''
                  }`}
                >
                  <Plus className="w-5 h-5 stroke-[2.6]" />
                </div>
              </button>

              <button
                onClick={() => setCurrentScreen('analytics')}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full transition-all duration-200 active:scale-95 ${
                  currentScreen === 'analytics'
                    ? 'bg-cobalt/10 text-cobalt font-bold'
                    : 'text-slate-500 hover:text-obsidian font-medium'
                }`}
              >
                <BarChart3 className="w-[18px] h-[18px] stroke-[2.2]" />
                <span className="text-[9.5px] leading-none">Stats</span>
              </button>

              <button
                onClick={() => setCurrentScreen('profile')}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full transition-all duration-200 active:scale-95 ${
                  currentScreen === 'profile'
                    ? 'bg-cobalt/10 text-cobalt font-bold'
                    : 'text-slate-500 hover:text-obsidian font-medium'
                }`}
              >
                <User className="w-[18px] h-[18px] stroke-[2.2]" />
                <span className="text-[9.5px] leading-none">Profile</span>
              </button>
            </div>
          </nav>
          )}

          {/* Add Meal Slide-Up Sheet Overlay */}
          {addMealOpen && (
            <AddMealHubScreen
              onClose={() => setAddMealOpen(false)}
              onNavigate={handleNavigate}
              onOpenSearch={handleOpenSearch}
              onQuickLogFood={f => {
                handleQuickLogFood(f, 1);
                setAddMealOpen(false);
              }}
            />
          )}

          {/* Synced Toast Notification */}
          <div
            className={`pointer-events-none transition-all duration-200 absolute bottom-[calc(5.2rem+env(safe-area-inset-bottom))] left-5 right-5 z-50 bg-[#141824]/95 backdrop-blur-xl border border-white/15 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center justify-between text-xs font-semibold ${
              toastMsg ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-cobalt-ice shadow-[0_0_8px_#38BDF8]" />
              <span>{toastMsg || ''}</span>
            </div>
            <span className="text-cobalt-ice text-[11px] font-bold">Saved</span>
          </div>
        </div>
      </main>
    </div>
  );
}
