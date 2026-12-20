import type { DbAdapter } from './client.js';

export const DEFAULT_USER_ID = 'user_alex';
export const DEFAULT_LOG_DATE = new Date().toISOString().slice(0, 10);

export async function seedDatabase(db: DbAdapter): Promise<void> {
  const now = new Date().toISOString();

  // 1. Seed default user
  const existingUser = await db.queryOne<{ id: string }>(
    'SELECT id FROM users WHERE id = $1',
    [DEFAULT_USER_ID]
  );

  if (!existingUser) {
    await db.execute(
      `INSERT INTO users (
        id, name, handle, age, height_cm, weight_kg, target_weight_kg,
        activity_level, goal_strategy, units, apple_health_sync,
        target_kcal, target_protein, target_carbs, target_fat, tdee_kcal, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        DEFAULT_USER_ID,
        'Alex Mercer',
        '@alexmercer',
        28,
        181,
        78.4,
        75.0,
        'Moderately Active (4-5x/wk)',
        'Cut (-0.5 kg/wk)',
        'Metric (kg / g)',
        1,
        2050,
        185,
        200,
        56,
        2540,
        now
      ]
    );
  }

  // 2. Seed food database (verified, recent, custom, and barcode items)
  const foodCountRow = await db.queryOne<{ cnt: number | string }>('SELECT COUNT(*) AS cnt FROM foods');
  const foodCount = Number(foodCountRow?.cnt ?? 0);

  if (foodCount === 0) {
    const foods = [
      {
        id: 'f1',
        name: 'Chicken Breast, Skinless, Grilled',
        art: 'ph-fork-knife',
        brand: 'USDA Verified',
        category: 'Verified DB',
        serving: '150g',
        serving_grams: 150,
        kcal: 248,
        protein: 46.5,
        carbs: 0.0,
        fat: 5.4,
        fiber: 0,
        potassium: 384,
        iron: 1.5,
        verified: 1,
        upc: null,
        nutri_grade: 'A',
        sugar: 0,
        sodium: 95
      },
      {
        id: 'f2',
        name: 'Hass Avocado, Raw Halves',
        art: 'ph-avocado',
        brand: 'NCCDB Verified',
        category: 'Recent',
        serving: '100g',
        serving_grams: 100,
        kcal: 160,
        protein: 2.0,
        carbs: 8.5,
        fat: 14.7,
        fiber: 6.7,
        potassium: 485,
        iron: 0.6,
        verified: 1,
        upc: null,
        nutri_grade: 'A',
        sugar: 0.7,
        sodium: 7
      },
      {
        id: 'f3',
        name: 'Sunny-Side Eggs & Sourdough',
        art: 'ph-egg-crack',
        brand: 'USDA Verified',
        category: 'Recent',
        serving: '185g',
        serving_grams: 185,
        kcal: 295,
        protein: 18.4,
        carbs: 24.0,
        fat: 13.2,
        fiber: 2.1,
        potassium: 195,
        iron: 2.4,
        verified: 1,
        upc: null,
        nutri_grade: 'B',
        sugar: 1.8,
        sodium: 340
      },
      {
        id: 'f4',
        name: 'Atlantic Salmon Fillet, Baked',
        art: 'ph-fish',
        brand: 'NCCDB Verified',
        category: 'Verified DB',
        serving: '150g',
        serving_grams: 150,
        kcal: 309,
        protein: 33.1,
        carbs: 0.0,
        fat: 18.5,
        fiber: 0,
        potassium: 576,
        iron: 0.8,
        verified: 1,
        upc: null,
        nutri_grade: 'A',
        sugar: 0,
        sodium: 82
      },
      {
        id: 'f5',
        name: 'Rolled Oats & Sliced Banana',
        art: 'ph-grains',
        brand: 'My Recipe',
        category: 'Custom',
        serving: '310g',
        serving_grams: 310,
        kcal: 380,
        protein: 14.0,
        carbs: 64.0,
        fat: 6.8,
        fiber: 8.4,
        potassium: 490,
        iron: 2.8,
        verified: 0,
        upc: null,
        nutri_grade: 'A',
        sugar: 14,
        sodium: 45
      },
      {
        id: 'f6',
        name: 'Steamed Broccoli & Greens',
        art: 'ph-carrot',
        brand: 'USDA Verified',
        category: 'Verified DB',
        serving: '150g',
        serving_grams: 150,
        kcal: 52,
        protein: 4.2,
        carbs: 10.5,
        fat: 0.6,
        fiber: 4.9,
        potassium: 474,
        iron: 1.1,
        verified: 1,
        upc: null,
        nutri_grade: 'A',
        sugar: 2.2,
        sodium: 48
      },
      {
        id: 'f7',
        name: 'Iced Cold Brew & Oat Milk',
        art: 'ph-coffee',
        brand: 'Barista Verified',
        category: 'Recent',
        serving: '350ml',
        serving_grams: 350,
        kcal: 65,
        protein: 1.5,
        carbs: 9.0,
        fat: 2.2,
        fiber: 0.8,
        potassium: 180,
        iron: 0.2,
        verified: 1,
        upc: null,
        nutri_grade: 'A',
        sugar: 4,
        sodium: 55
      },
      {
        id: 'f8',
        name: 'Artisan Sourdough Slice',
        art: 'ph-bread',
        brand: 'Custom Bakery',
        category: 'Custom',
        serving: '65g',
        serving_grams: 65,
        kcal: 162,
        protein: 5.8,
        carbs: 31.0,
        fat: 0.8,
        fiber: 1.9,
        potassium: 88,
        iron: 2.1,
        verified: 0,
        upc: null,
        nutri_grade: 'B',
        sugar: 1.5,
        sodium: 290
      },
      {
        id: 'f9',
        name: 'Steamed Jasmine Rice',
        art: 'ph-bowl-food',
        brand: 'USDA Verified',
        category: 'Verified DB',
        serving: '150g',
        serving_grams: 150,
        kcal: 195,
        protein: 4.0,
        carbs: 42.3,
        fat: 0.5,
        fiber: 0.6,
        potassium: 52,
        iron: 1.8,
        verified: 1,
        upc: null,
        nutri_grade: 'A',
        sugar: 0.1,
        sodium: 2
      },
      {
        id: 'f10',
        name: 'Greek Yogurt 0% & Wild Blueberries',
        art: 'ph-ice-cream',
        brand: 'USDA Verified',
        category: 'Recent',
        serving: '280g',
        serving_grams: 280,
        kcal: 245,
        protein: 28.0,
        carbs: 26.0,
        fat: 2.0,
        fiber: 3.1,
        potassium: 340,
        iron: 0.4,
        verified: 1,
        upc: null,
        nutri_grade: 'A',
        sugar: 15,
        sodium: 75
      },
      // Barcode Products
      {
        id: 'bc_085004192841',
        name: 'High-Protein Skyr & Whey Carton',
        art: 'ph-package',
        brand: 'NORDIC DAIRY LABS',
        category: 'Verified DB',
        serving: '170g (1 Cup)',
        serving_grams: 170,
        kcal: 110,
        protein: 19.0,
        carbs: 7.0,
        fat: 0.5,
        fiber: 0,
        potassium: 220,
        iron: 0.1,
        verified: 1,
        upc: '085004192841',
        nutri_grade: 'A',
        sugar: 5,
        sodium: 65
      },
      {
        id: 'bc_012000161155',
        name: 'Arctic Whey Isolate Ready-to-Drink',
        art: 'ph-brandy',
        brand: 'KRYO NUTRITION',
        category: 'Verified DB',
        serving: '330ml Bottle',
        serving_grams: 330,
        kcal: 160,
        protein: 32.0,
        carbs: 4.0,
        fat: 1.5,
        fiber: 1,
        potassium: 310,
        iron: 0.5,
        verified: 1,
        upc: '012000161155',
        nutri_grade: 'A',
        sugar: 2,
        sodium: 140
      },
      {
        id: 'bc_041303001233',
        name: 'Steel-Cut Protein Oats Cup',
        art: 'ph-grains',
        brand: 'OAT & CO',
        category: 'Verified DB',
        serving: '75g Dry Cup',
        serving_grams: 75,
        kcal: 280,
        protein: 15.0,
        carbs: 44.0,
        fat: 5.0,
        fiber: 7.0,
        potassium: 260,
        iron: 2.3,
        verified: 1,
        upc: '041303001233',
        nutri_grade: 'A',
        sugar: 6,
        sodium: 115
      },
      {
        id: 'bc_038000138416',
        name: 'Matcha & Almond Protein Bar',
        art: 'ph-package',
        brand: 'PURE GREENS',
        category: 'Verified DB',
        serving: '60g Bar',
        serving_grams: 60,
        kcal: 220,
        protein: 20.0,
        carbs: 19.0,
        fat: 8.0,
        fiber: 6.0,
        potassium: 190,
        iron: 1.4,
        verified: 1,
        upc: '038000138416',
        nutri_grade: 'B',
        sugar: 4,
        sodium: 160
      }
    ];

    for (const f of foods) {
      await db.execute(
        `INSERT INTO foods (
          id, name, art, brand, category, serving, serving_grams,
          kcal, protein, carbs, fat, fiber, potassium, iron, verified,
          upc, nutri_grade, sugar, sodium, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [
          f.id, f.name, f.art, f.brand, f.category, f.serving, f.serving_grams,
          f.kcal, f.protein, f.carbs, f.fat, f.fiber, f.potassium, f.iron, f.verified,
          f.upc, f.nutri_grade, f.sugar, f.sodium, now
        ]
      );
    }
  }

  // Migrate legacy icon token on existing databases
  await db.execute("UPDATE foods SET art = 'ph-fork-knife' WHERE art = 'ph-drumstick'");
  await db.execute("UPDATE meal_logs SET art = 'ph-fork-knife' WHERE art = 'ph-drumstick'");

  // Ensure bilingual Georgian & everyday international staples exist (idempotent)
  const regionalFoods = [
    { id: 'ge_tonis_puri', name: 'თონის პური (Tonis Puri Bread)', art: 'ph-bread', brand: 'Georgian Bakery', serving: '100g', serving_grams: 100, kcal: 265, protein: 8.8, carbs: 53.0, fat: 1.3, fiber: 2.8, sugar: 1.5, sodium: 420 },
    { id: 'ge_shotis_puri', name: 'შოთის პური (Shotis Puri Bread)', art: 'ph-bread', brand: 'Georgian Bakery', serving: '100g', serving_grams: 100, kcal: 260, protein: 8.5, carbs: 52.0, fat: 1.2, fiber: 2.6, sugar: 1.4, sodium: 410 },
    { id: 'ge_khachapuri_im', name: 'იმერული ხაჭაპური (Imeruli Khachapuri)', art: 'ph-pizza', brand: 'Georgian Kitchen', serving: '150g slice', serving_grams: 150, kcal: 420, protein: 16.5, carbs: 39.0, fat: 22.0, fiber: 1.8, sugar: 2.2, sodium: 690 },
    { id: 'ge_khachapuri_ad', name: 'აჭარული ხაჭაპური (Adjarian Khachapuri)', art: 'ph-pizza', brand: 'Georgian Kitchen', serving: '250g', serving_grams: 250, kcal: 735, protein: 28.0, carbs: 64.0, fat: 40.5, fiber: 2.4, sugar: 3.1, sodium: 1050 },
    { id: 'ge_khinkali', name: 'ხინკალი (Khinkali Dumplings)', art: 'ph-bowl-food', brand: 'Georgian Kitchen', serving: '3 pcs (270g)', serving_grams: 270, kcal: 495, protein: 23.0, carbs: 52.0, fat: 21.0, fiber: 2.0, sugar: 1.2, sodium: 780 },
    { id: 'ge_lobiani', name: 'ლობიანი (Lobiani Bean Bread)', art: 'ph-bread', brand: 'Georgian Bakery', serving: '150g slice', serving_grams: 150, kcal: 365, protein: 12.0, carbs: 52.5, fat: 11.5, fiber: 6.2, sugar: 2.0, sodium: 540 },
    { id: 'ge_mtsvadi', name: 'მწვადი (Mtsvadi Grilled Skewers)', art: 'ph-fork-knife', brand: 'Georgian Grill', serving: '180g', serving_grams: 180, kcal: 430, protein: 36.0, carbs: 1.5, fat: 31.0, fiber: 0.2, sugar: 0.5, sodium: 420 },
    { id: 'ge_matsoni', name: 'მაწონი (Matsoni Yogurt)', art: 'ph-ice-cream', brand: 'Georgian Dairy', serving: '200g', serving_grams: 200, kcal: 126, protein: 7.4, carbs: 9.0, fat: 6.6, fiber: 0, sugar: 8.5, sodium: 90 },
    { id: 'ge_sulguni', name: 'სულგუნი (Sulguni Cheese)', art: 'ph-package', brand: 'Georgian Dairy', serving: '50g', serving_grams: 50, kcal: 145, protein: 10.2, carbs: 0.5, fat: 11.4, fiber: 0, sugar: 0.4, sodium: 410 },
    { id: 'ge_mchadi', name: 'ჭადი (Mchadi Cornbread)', art: 'ph-bread', brand: 'Georgian Kitchen', serving: '100g', serving_grams: 100, kcal: 235, protein: 4.5, carbs: 42.0, fat: 5.5, fiber: 3.1, sugar: 0.8, sodium: 210 },
    { id: 'ge_lobio', name: 'ლობიო (Lobio Bean Stew)', art: 'ph-bowl-food', brand: 'Georgian Kitchen', serving: '250g', serving_grams: 250, kcal: 280, protein: 15.5, carbs: 42.0, fat: 5.8, fiber: 11.5, sugar: 3.0, sodium: 520 },
    { id: 'ge_pkhali', name: 'ფხალი (Pkhali Spinach & Walnut)', art: 'ph-carrot', brand: 'Georgian Kitchen', serving: '100g', serving_grams: 100, kcal: 175, protein: 5.2, carbs: 8.4, fat: 14.0, fiber: 3.8, sugar: 1.8, sodium: 290 },
    { id: 'ge_satsivi', name: 'საცივი (Satsivi Chicken in Walnut Sauce)', art: 'ph-fork-knife', brand: 'Georgian Kitchen', serving: '200g', serving_grams: 200, kcal: 410, protein: 24.0, carbs: 6.5, fat: 32.0, fiber: 2.2, sugar: 1.5, sodium: 480 },
    { id: 'ge_chakapuli', name: 'ჩაქაფული (Chakapuli Herb Stew)', art: 'ph-bowl-food', brand: 'Georgian Kitchen', serving: '250g', serving_grams: 250, kcal: 340, protein: 28.0, carbs: 9.0, fat: 21.0, fiber: 2.5, sugar: 2.2, sodium: 510 },
    { id: 'ge_churchkhela', name: 'ჩურჩხელა (Churchkhela)', art: 'ph-grains', brand: 'Georgian Sweets', serving: '100g', serving_grams: 100, kcal: 410, protein: 8.5, carbs: 49.0, fat: 21.5, fiber: 3.6, sugar: 38.0, sodium: 15 },
    { id: 'ge_beef_steak', name: 'საქონლის სტეიკი (Grilled Beef Steak)', art: 'ph-fork-knife', brand: 'USDA Verified', serving: '200g', serving_grams: 200, kcal: 410, protein: 54.0, carbs: 0, fat: 20.0, fiber: 0, sugar: 0, sodium: 110 },
    { id: 'ge_chicken_fillet', name: 'ქათმის ფილე (Grilled Chicken Fillet)', art: 'ph-fork-knife', brand: 'USDA Verified', serving: '180g', serving_grams: 180, kcal: 297, protein: 55.8, carbs: 0, fat: 6.5, fiber: 0, sugar: 0, sodium: 130 },
    { id: 'ge_caesar_salad', name: 'ცეზარის სალათი (Chicken Caesar Salad)', art: 'ph-carrot', brand: 'Verified DB', serving: '260g', serving_grams: 260, kcal: 340, protein: 27.0, carbs: 14.0, fat: 19.0, fiber: 3.5, sugar: 2.5, sodium: 580 },
    { id: 'ge_ice_cream', name: 'ნაყინი ვანილის (Vanilla Ice Cream)', art: 'ph-ice-cream', brand: 'Dessert DB', serving: '100g', serving_grams: 100, kcal: 207, protein: 3.5, carbs: 24.0, fat: 11.0, fiber: 0.7, sugar: 21.0, sodium: 80 },
    { id: 'ge_cheesecake', name: 'ჩიზქეიქი (Classic Cheesecake)', art: 'ph-ice-cream', brand: 'Dessert DB', serving: '120g slice', serving_grams: 120, kcal: 385, protein: 6.6, carbs: 30.5, fat: 27.0, fiber: 0.6, sugar: 22.0, sodium: 320 }
  ];

  for (const rf of regionalFoods) {
    const exists = await db.queryOne<{ id: string }>('SELECT id FROM foods WHERE id = $1', [rf.id]);
    if (!exists) {
      await db.execute(
        `INSERT INTO foods (
          id, name, art, brand, category, serving, serving_grams,
          kcal, protein, carbs, fat, fiber, potassium, iron, verified,
          upc, nutri_grade, sugar, sodium, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [
          rf.id, rf.name, rf.art, rf.brand, 'Verified DB', rf.serving, rf.serving_grams,
          rf.kcal, rf.protein, rf.carbs, rf.fat, rf.fiber, 0, 0, 1,
          null, 'B', rf.sugar, rf.sodium, now
        ]
      );
    }
  }

  // 3. Seed today's initial meal logs (matching spec totals: 1015 kcal eaten, 1035 left)
  const mealCountRow = await db.queryOne<{ cnt: number | string }>(
    'SELECT COUNT(*) AS cnt FROM meal_logs WHERE user_id = $1',
    [DEFAULT_USER_ID]
  );
  if (Number(mealCountRow?.cnt ?? 0) === 0) {
    const initialMeals = [
      {
        id: 'm1',
        time: '08:30',
        meal_type: 'Breakfast',
        name: 'Greek Yogurt 0% & Wild Blueberries',
        art: 'ph-ice-cream',
        source: 'VERIFIED DB',
        grams: 280,
        kcal: 245,
        protein: 28,
        carbs: 26,
        fat: 2
      },
      {
        id: 'm2',
        time: '13:15',
        meal_type: 'Lunch',
        name: 'Grilled Atlantic Salmon & Jasmine Rice',
        art: 'ph-fish',
        source: 'AI VISION',
        grams: 440,
        kcal: 640,
        protein: 44,
        carbs: 62,
        fat: 22
      },
      {
        id: 'm3',
        time: '16:40',
        meal_type: 'Snack',
        name: 'KRYO Whey Isolate Shaker (Arctic Vanilla)',
        art: 'ph-brandy',
        source: 'BARCODE',
        grams: 34,
        kcal: 130,
        protein: 27,
        carbs: 2,
        fat: 1.5
      }
    ];

    for (const m of initialMeals) {
      await db.execute(
        `INSERT INTO meal_logs (
          id, user_id, log_date, time, meal_type, name, art, source,
          grams, kcal, protein, carbs, fat, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          m.id, DEFAULT_USER_ID, DEFAULT_LOG_DATE, m.time, m.meal_type,
          m.name, m.art, m.source, m.grams, m.kcal, m.protein, m.carbs, m.fat, now
        ]
      );
    }
  }

  // 4. Seed weight & expenditure telemetry
  const weightCountRow = await db.queryOne<{ cnt: number | string }>(
    'SELECT COUNT(*) AS cnt FROM weight_logs WHERE user_id = $1',
    [DEFAULT_USER_ID]
  );
  if (Number(weightCountRow?.cnt ?? 0) === 0) {
    const entries = [
      { id: 'w1', daysAgo: 28, scale: 80.3, trend: 80.2, tdee: 2440 },
      { id: 'w2', daysAgo: 21, scale: 79.9, trend: 79.7, tdee: 2475 },
      { id: 'w3', daysAgo: 14, scale: 79.2, trend: 79.1, tdee: 2510 },
      { id: 'w4', daysAgo: 7, scale: 78.9, trend: 78.7, tdee: 2525 },
      { id: 'w5', daysAgo: 0, scale: 78.7, trend: 78.4, tdee: 2540 }
    ];
    for (const w of entries) {
      const d = new Date(Date.now() - w.daysAgo * 86400_000).toISOString().slice(0, 10);
      await db.execute(
        `INSERT INTO weight_logs (
          id, user_id, log_date, scale_weight_kg, trend_weight_kg, expenditure_kcal, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [w.id, DEFAULT_USER_ID, d, w.scale, w.trend, w.tdee, now]
      );
    }
  }

  // 5. Seed initial custom meal
  const customMealCount = await db.queryOne<{ cnt: number | string }>(
    'SELECT COUNT(*) AS cnt FROM custom_meals WHERE user_id = $1',
    [DEFAULT_USER_ID]
  );
  if (Number(customMealCount?.cnt ?? 0) === 0) {
    const items = [
      { name: 'Chicken Breast, Grilled', art: 'ph-fork-knife', grams: 180, kcal: 297, p: 55.8, c: 0, f: 6.5 },
      { name: 'Hass Avocado Halves', art: 'ph-avocado', grams: 60, kcal: 96, p: 1.2, c: 5.1, f: 8.8 }
    ];
    await db.execute(
      `INSERT INTO custom_meals (
        id, user_id, name, art, items_json, total_grams, total_kcal,
        total_protein, total_carbs, total_fat, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        'cm1',
        DEFAULT_USER_ID,
        'Post-Workout Power Bowl',
        'ph-cooking-pot',
        JSON.stringify(items),
        240,
        393,
        57,
        5.1,
        15.3,
        now
      ]
    );
  }

  // Coach chat starts empty by default (populated only by real user messages)
}
