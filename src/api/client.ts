import type {
  BarcodeProduct,
  CoachMessage,
  DailyLogsResponse,
  ExpenditureAnalytics,
  FoodItem,
  OAuthProviderInfo,
  ParsedNaturalItem,
  UserProfile,
  VisionDetectedItem,
  WeeklyDaySummary
} from '../types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const { headers, ...rest } = options || {};
  const res = await fetch(url, {
    ...rest,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface AuthSessionResponse {
  user: UserProfile;
  providers: string[];
  hasPassword: boolean;
}

export const kryoApi = {
  getAuthProviders() {
    return request<{ providers: OAuthProviderInfo[]; callbackBaseUrl: string }>(
      '/v1/auth/providers'
    );
  },

  register(payload: { name: string; email: string; password: string }) {
    return request<AuthSessionResponse>('/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  login(payload: { email: string; password: string }) {
    return request<AuthSessionResponse>('/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  logout() {
    return request<{ ok: boolean }>('/v1/auth/logout', { method: 'POST' });
  },

  logoutAll() {
    return request<{ ok: boolean }>('/v1/auth/logout-all', { method: 'POST' });
  },

  deleteAccount() {
    return request<{ ok: boolean }>('/v1/auth/account', { method: 'DELETE' });
  },

  changePassword(payload: { currentPassword?: string; newPassword: string }) {
    return request<{ ok: boolean; hasPassword: boolean }>('/v1/auth/password', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  getMe() {
    return request<AuthSessionResponse>('/v1/auth/me');
  },
  getDailyLogs(date?: string) {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return request<DailyLogsResponse>(`/v1/logs/daily${qs}`);
  },

  getWeeklyLogs(endDate?: string, days = 7) {
    const params = new URLSearchParams({ days: String(days) });
    if (endDate) params.set('endDate', endDate);
    return request<{ endDate: string; targetKcal: number; days: WeeklyDaySummary[] }>(
      `/v1/logs/week?${params.toString()}`
    );
  },

  getRecommendedRecipes() {
    return request<{
      items: Array<{
        id: string;
        name: string;
        category: string;
        area: string;
        imageUrl: string;
        ingredients: string[];
        instructions: string;
        kcal: number;
        p: number;
        c: number;
        f: number;
        servingGrams: number;
      }>;
    }>('/v1/recipes/recommended');
  },

  logMeal(payload: {
    name: string;
    art: string;
    source: string;
    mealType?: string;
    grams: number;
    kcal: number;
    p: number;
    c: number;
    f: number;
    time?: string;
    logDate?: string;
  }) {
    const now = new Date();
    const localTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return request<DailyLogsResponse>('/v1/logs/daily', {
      method: 'POST',
      body: JSON.stringify({ ...payload, time: payload.time || localTime })
    });
  },

  updateMeal(
    id: string,
    payload: { name?: string; grams?: number; kcal?: number; p?: number; c?: number; f?: number; logDate?: string },
    date?: string
  ) {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return request<DailyLogsResponse>(`/v1/logs/daily/${encodeURIComponent(id)}${qs}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  deleteMeal(id: string, date?: string) {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return request<DailyLogsResponse>(`/v1/logs/daily/${encodeURIComponent(id)}${qs}`, {
      method: 'DELETE'
    });
  },

  analyzeMealVision(payload: { imageBase64?: string; filename?: string; preset?: string; hint?: string }) {
    return request<{ model: string; items: VisionDetectedItem[] }>('/v1/vision/analyze-meal', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  getBarcodeProduct(upc: string) {
    return request<BarcodeProduct>(`/v1/foods/barcode/${encodeURIComponent(upc)}`);
  },

  analyzeNutritionLabel(payload: { imageBase64: string }) {
    return request<{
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
    }>('/v1/vision/analyze-label', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  saveBarcodeProduct(payload: {
    upc: string;
    brand: string;
    name: string;
    servingSize: string;
    servingGrams: number;
    kcal: number;
    p: number;
    c: number;
    f: number;
    fiber?: number;
    sugar?: number;
    sodium?: number;
  }) {
    return request<BarcodeProduct>('/v1/foods/barcode', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  searchFoods(q: string, tab: string) {
    const params = new URLSearchParams({ q, tab });
    return request<{
      query: string;
      tab: string;
      totalVerifiedLabel: string;
      verifiedCount?: number;
      items: FoodItem[];
    }>(`/v1/foods/search?${params.toString()}`);
  },

  createFood(payload: {
    name: string;
    brand?: string;
    art?: string;
    servingGrams: number;
    kcal: number;
    p: number;
    c: number;
    f: number;
  }) {
    return request<FoodItem>('/v1/foods', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  getCustomMeals() {
    return request<{
      items: Array<{
        id: string;
        name: string;
        art: string;
        items: ParsedNaturalItem[];
        totalGrams: number;
        totalKcal: number;
        totalProtein: number;
        totalCarbs: number;
        totalFat: number;
      }>;
    }>('/v1/foods/custom-meals');
  },

  saveCustomMeal(payload: { name: string; art?: string; items: ParsedNaturalItem[] }) {
    return request<{ id: string; name: string; totalGrams: number; totalKcal: number }>(
      '/v1/foods/custom-meals',
      {
        method: 'POST',
        body: JSON.stringify(payload)
      }
    );
  },

  parseNaturalLog(prompt: string) {
    return request<{
      prompt: string;
      engine: string;
      items: ParsedNaturalItem[];
      totals: { grams: number; kcal: number; p: number; c: number; f: number };
    }>('/v1/ai/parse-natural-log', {
      method: 'POST',
      body: JSON.stringify({ prompt })
    });
  },

  getCoachChat() {
    return request<{ messages: CoachMessage[] }>('/v1/ai/coach-chat');
  },

  sendCoachMessage(message: string, date?: string) {
    return request<{ reply: string; messages: CoachMessage[]; memory?: string }>(
      '/v1/ai/coach-chat',
      {
        method: 'POST',
        body: JSON.stringify({ message, date })
      }
    );
  },

  clearCoachChat() {
    return request<{ messages: CoachMessage[] }>('/v1/ai/coach-chat', {
      method: 'DELETE'
    });
  },

  getAiSettings() {
    return request<{
      name: string;
      style: string;
      memory: string;
      learnFromChats: boolean;
      gogginsTheme: boolean;
    }>('/v1/ai/settings');
  },

  updateAiSettings(settings: {
    name?: string;
    style?: string;
    memory?: string;
    learnFromChats?: boolean;
    gogginsTheme?: boolean;
  }) {
    return request<{
      name: string;
      style: string;
      memory: string;
      learnFromChats: boolean;
      gogginsTheme: boolean;
    }>('/v1/ai/settings', {
      method: 'PUT',
      body: JSON.stringify(settings)
    });
  },

  getExpenditureAnalytics(range = '30d', goal?: string) {
    const params = new URLSearchParams({ range });
    if (goal) params.set('goal', goal);
    return request<ExpenditureAnalytics>(`/v1/analytics/expenditure?${params.toString()}`);
  },

  logWeighIn(scaleWeightKg: number) {
    return request<{ scaleWeightKg: number; trendWeightKg: number; expenditureKcal: number }>(
      '/v1/analytics/weigh-in',
      {
        method: 'POST',
        body: JSON.stringify({ scaleWeightKg })
      }
    );
  },

  applyCheckIn(goal?: string) {
    return request<{ applied: boolean; deltaKcal: number; profile: UserProfile }>(
      '/v1/analytics/apply-checkin',
      {
        method: 'POST',
        body: JSON.stringify({ goal })
      }
    );
  },

  getSupportTickets() {
    return request<{
      isAdmin: boolean;
      items: Array<{
        id: string;
        category: string;
        message: string;
        appVersion: string;
        status: string;
        adminReply: string | null;
        repliedAt: string | null;
        createdAt: string;
      }>;
    }>('/v1/support/tickets');
  },

  getAdminSupportTickets() {
    return request<{
      items: Array<{
        id: string;
        userName: string;
        userEmail: string;
        category: string;
        message: string;
        appVersion: string;
        deviceInfo: string;
        status: string;
        adminReply: string | null;
        repliedAt: string | null;
        createdAt: string;
      }>;
    }>('/v1/support/admin/tickets');
  },

  replyAdminSupportTicket(id: string, payload: { reply: string; status: 'open' | 'answered' | 'resolved' }) {
    return request<{
      ok: boolean;
      id: string;
      status: string;
      adminReply: string | null;
      repliedAt: string | null;
    }>(`/v1/support/admin/tickets/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  submitSupportTicket(payload: {
    category: string;
    message: string;
    appVersion?: string;
    deviceInfo?: string;
  }) {
    return request<{
      item: {
        id: string;
        category: string;
        message: string;
        appVersion: string;
        status: string;
        adminReply: string | null;
        repliedAt: string | null;
        createdAt: string;
      };
    }>('/v1/support/tickets', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  deleteSupportTicket(id: string) {
    return request<{ ok: boolean; id: string }>(
      `/v1/support/tickets/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  getSupportMessages(ticketId: string) {
    return request<{
      items: Array<{
        id: string;
        senderRole: 'user' | 'admin';
        senderName: string;
        text: string;
        createdAt: string;
      }>;
    }>(`/v1/support/tickets/${encodeURIComponent(ticketId)}/messages`);
  },

  sendSupportMessage(ticketId: string, text: string, asAdmin?: boolean) {
    return request<{
      item: {
        id: string;
        senderRole: 'user' | 'admin';
        senderName: string;
        text: string;
        createdAt: string;
      };
      status: string;
    }>(`/v1/support/tickets/${encodeURIComponent(ticketId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text, asAdmin })
    });
  },

  getPushPublicKey() {
    return request<{ configured: boolean; publicKey: string | null }>('/v1/push/public-key');
  },

  subscribePush(subscription: PushSubscriptionJSON) {
    return request<{ ok: boolean }>('/v1/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({ subscription })
    });
  },

  unsubscribePush(endpoint?: string) {
    return request<{ ok: boolean }>('/v1/push/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ endpoint })
    });
  },

  getNotificationPrefs() {
    return request<{
      supportAlerts: boolean;
      mealRemindersEnabled: boolean;
      reminders: Array<{ id: string; time: string; label: string }>;
      timezone: string;
    }>('/v1/push/preferences');
  },

  saveNotificationPrefs(prefs: {
    supportAlerts: boolean;
    mealRemindersEnabled: boolean;
    reminders: Array<{ id: string; time: string; label: string }>;
    timezone: string;
  }) {
    return request<{
      supportAlerts: boolean;
      mealRemindersEnabled: boolean;
      reminders: Array<{ id: string; time: string; label: string }>;
      timezone: string;
    }>('/v1/push/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs)
    });
  },

  sendTestPush() {
    return request<{ ok: boolean; sent: number }>('/v1/push/test', { method: 'POST' });
  },

  getUserProfile() {
    return request<UserProfile>('/v1/users/profile');
  },

  updateUserProfile(profile: Partial<UserProfile>) {
    return request<UserProfile>('/v1/users/profile', {
      method: 'PUT',
      body: JSON.stringify(profile)
    });
  }
};
