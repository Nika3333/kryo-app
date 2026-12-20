interface FoodBadgeProps {
  art?: string;
  name?: string;
  sizeClass?: string;
  iconSize?: string;
}

const ART_STYLES: Record<string, string> = {
  'ph-fork-knife': 'bg-slate-100 text-slate-600',
  'ph-barbell': 'bg-emerald-50 text-emerald-600',
  'ph-fish': 'bg-sky-50 text-sky-600',
  'ph-avocado': 'bg-emerald-50 text-emerald-600',
  'ph-grains': 'bg-amber-50 text-amber-600',
  'ph-bowl-food': 'bg-orange-50 text-orange-500',
  'ph-egg-crack': 'bg-yellow-50 text-amber-600',
  'ph-ice-cream': 'bg-pink-50 text-pink-500',
  'ph-carrot': 'bg-emerald-50 text-emerald-600',
  'ph-bread': 'bg-amber-50 text-amber-700',
  'ph-coffee': 'bg-stone-100 text-stone-600',
  'ph-brandy': 'bg-blue-50 text-blue-600',
  'ph-package': 'bg-cyan-50 text-cyan-600',
  'ph-cooking-pot': 'bg-rose-50 text-rose-500',
  'ph-trend-up': 'bg-blue-50 text-blue-600',
  'ph-barcode': 'bg-sky-50 text-sky-600',
  'ph-heartbeat': 'bg-rose-50 text-rose-500'
};

interface VisualMatch {
  emoji: string;
  bg: string;
}

const NAME_MATCHERS: Array<[RegExp, string, string]> = [
  [/\b(beef|steak|sirloin|ribeye|brisket|roast|veal|lamb|pork\s*chop|bacon|meat)\b/i, '🥩', 'bg-rose-50'],
  [/\b(burger|hamburger|cheeseburger)\b/i, '🍔', 'bg-amber-50'],
  [/\b(hot\s*dog|sausage)\b/i, '🌭', 'bg-orange-50'],
  [/\b(chicken|poultry|turkey|wing|nugget|drumstick)\b/i, '🍗', 'bg-amber-50'],
  [/\b(shrimp|prawn|crab|lobster)\b/i, '🍤', 'bg-orange-50'],
  [/\b(sushi|maki|nigiri|roll)\b/i, '🍣', 'bg-sky-50'],
  [/\b(salmon|tuna|fish|cod|tilapia|trout|sardine|mackerel)\b/i, '🐟', 'bg-sky-50'],
  [/\b(egg|eggs|omelet|omelette|scramble|frittata)\b/i, '🍳', 'bg-yellow-50'],
  [/\b(salad|greens|lettuce|spinach|arugula|kale|caesar|cucumber|broccoli|veg|veggie|vegetable)\b/i, '🥗', 'bg-emerald-50'],
  [/\b(carrot)\b/i, '🥕', 'bg-orange-50'],
  [/\b(avocado|guac|guacamole)\b/i, '🥑', 'bg-emerald-50'],
  [/\b(ice\s*cream|gelato|sorbet|sundae|froyo)\b/i, '🍨', 'bg-pink-50'],
  [/\b(cake|cheesecake|brownie|cupcake|dessert|pastry|pie|tiramisu)\b/i, '🍰', 'bg-pink-50'],
  [/\b(cookie|biscuit|oreo)\b/i, '🍪', 'bg-amber-50'],
  [/\b(donut|doughnut)\b/i, '🍩', 'bg-pink-50'],
  [/\b(chocolate|cocoa|fudge)\b/i, '🍫', 'bg-amber-50'],
  [/\b(honey|maple\s*syrup|syrup)\b/i, '🍯', 'bg-amber-50'],
  [/\b(peanut|almond|walnut|cashew|nut\s*butter|pistachio|nuts)\b/i, '🥜', 'bg-amber-50'],
  [/\b(pizza|flatbread)\b/i, '🍕', 'bg-orange-50'],
  [/\b(pasta|spaghetti|noodle|ramen|penne|macaroni|lasagna|fettuccine|fusilli)\b/i, '🍝', 'bg-amber-50'],
  [/\b(rice|risotto|quinoa|jasmine|basmati|fried\s*rice)\b/i, '🍚', 'bg-slate-100'],
  [/\b(soup|stew|broth|chili|curry)\b/i, '🍲', 'bg-orange-50'],
  [/\b(taco|burrito|quesadilla|wrap)\b/i, '🌯', 'bg-amber-50'],
  [/\b(sandwich|sub|panini)\b/i, '🥪', 'bg-amber-50'],
  [/\b(bread|toast|sourdough|bagel|baguette|bun|croissant|muffin)\b/i, '🍞', 'bg-amber-50'],
  [/\b(pancake|waffle)\b/i, '🥞', 'bg-amber-50'],
  [/\b(oat|oats|oatmeal|porridge|granola|cereal|muesli)\b/i, '🥣', 'bg-amber-50'],
  [/\b(yogurt|yoghurt|skyr|kefir|milk|cottage\s*cheese)\b/i, '🥛', 'bg-sky-50'],
  [/\b(cheese|cheddar|mozzarella|feta|parmesan)\b/i, '🧀', 'bg-yellow-50'],
  [/\b(banana)\b/i, '🍌', 'bg-yellow-50'],
  [/\b(apple)\b/i, '🍎', 'bg-rose-50'],
  [/\b(berry|berries|strawberry|blueberry|raspberry|blackberry)\b/i, '🍓', 'bg-rose-50'],
  [/\b(orange|mandarin|clementine|citrus|mango)\b/i, '🍊', 'bg-orange-50'],
  [/\b(potato|fries|sweet\s*potato)\b/i, '🥔', 'bg-amber-50'],
  [/\b(coffee|espresso|latte|cappuccino|americano|cold\s*brew|mocha)\b/i, '☕', 'bg-stone-100'],
  [/\b(matcha|tea|chai)\b/i, '🍵', 'bg-emerald-50'],
  [/\b(shake|smoothie|whey|protein\s*shake|juice)\b/i, '🥤', 'bg-blue-50'],
  [/\b(water)\b/i, '💧', 'bg-sky-50']
];

const ART_EMOJI_FALLBACK: Record<string, VisualMatch> = {
  'ph-fish': { emoji: '🐟', bg: 'bg-sky-50' },
  'ph-egg-crack': { emoji: '🍳', bg: 'bg-yellow-50' },
  'ph-avocado': { emoji: '🥑', bg: 'bg-emerald-50' },
  'ph-bread': { emoji: '🍞', bg: 'bg-amber-50' },
  'ph-carrot': { emoji: '🥗', bg: 'bg-emerald-50' },
  'ph-coffee': { emoji: '☕', bg: 'bg-stone-100' },
  'ph-ice-cream': { emoji: '🍨', bg: 'bg-pink-50' },
  'ph-pizza': { emoji: '🍕', bg: 'bg-orange-50' },
  'ph-brandy': { emoji: '🥤', bg: 'bg-blue-50' },
  'ph-grains': { emoji: '🥣', bg: 'bg-amber-50' },
  'ph-bowl-food': { emoji: '🍽️', bg: 'bg-orange-50' },
  'ph-fork-knife': { emoji: '🍽️', bg: 'bg-slate-100' },
  'ph-cooking-pot': { emoji: '🍲', bg: 'bg-rose-50' }
};

export function resolveFoodVisual(name?: string, art?: string): VisualMatch | null {
  if (name) {
    for (const [regex, emoji, bg] of NAME_MATCHERS) {
      if (regex.test(name)) return { emoji, bg };
    }
  }
  if (art && ART_EMOJI_FALLBACK[art]) {
    return ART_EMOJI_FALLBACK[art];
  }
  return null;
}

export function FoodBadge({
  art = 'ph-bowl-food',
  name,
  sizeClass = 'w-11 h-11',
  iconSize = 'text-[22px]'
}: FoodBadgeProps) {
  const visual = resolveFoodVisual(name, art);
  if (visual) {
    return (
      <div
        className={`${sizeClass} rounded-2xl ${visual.bg} flex items-center justify-center shrink-0 select-none`}
      >
        <span className={`${iconSize} leading-none`} role="img" aria-hidden="true">
          {visual.emoji}
        </span>
      </div>
    );
  }
  const tone = ART_STYLES[art] || 'bg-blue-50 text-blue-600';
  return (
    <div className={`${sizeClass} rounded-2xl ${tone} flex items-center justify-center shrink-0`}>
      <i className={`ph-duotone ${art} ${iconSize}`} />
    </div>
  );
}
