import { useState } from 'react';

interface FoodBadgeProps {
  art?: string;
  name?: string;
  sizeClass?: string;
  iconSize?: string;
}

interface VectorMatch {
  code: string; // Google Noto lowercase hex codepoint
  emoji: string; // Fallback colored emoji (never grey outline icon)
  bg: string;
  alt: string;
}

// Strict word boundaries on short words so "steak" never matches "tea"!
// Drinks are checked before grain modifiers like "oat milk".
const NAME_MATCHERS: Array<[RegExp, string, string, string, string]> = [
  [/(coffee|espresso|latte|cappuccino|americano|cold\s*brew|mocha|ყავა)/i, '2615', '☕', 'bg-stone-100', 'Coffee'],
  [/(\bmatcha\b|\btea\b|\bchai\b|ჩაი)/i, '1f375', '🍵', 'bg-emerald-50', 'Tea'],
  [/(shake|smoothie|whey|protein\s*shake|\bjuice\b|შეიკი|პროტეინი|წვენი)/i, '1f964', '🥤', 'bg-blue-50', 'Shake'],
  [/(\bwater\b|წყალი)/i, '1f4a7', '💧', 'bg-sky-50', 'Water'],
  [/(beef|steak|sirloin|ribeye|brisket|roast|veal|lamb|pork|bacon|\bmeat\b|საქონლის|სტეიკი|მწვადი|ხორცი)/i, '1f969', '🥩', 'bg-rose-50', 'Meat'],
  [/(burger|hamburger|cheeseburger|ბურგერი)/i, '1f354', '🍔', 'bg-amber-50', 'Burger'],
  [/(hot\s*dog|sausage|სოსისი|ძეხვი)/i, '1f32d', '🌭', 'bg-orange-50', 'Sausage'],
  [/(chicken|poultry|turkey|\bwing\b|wings|nugget|drumstick|ქათმის|ქათამი|საცივი)/i, '1f357', '🍗', 'bg-amber-50', 'Poultry'],
  [/(shrimp|prawn|\bcrab\b|lobster|კრევეტი)/i, '1f364', '🍤', 'bg-orange-50', 'Seafood'],
  [/(sushi|maki|nigiri|სუში)/i, '1f363', '🍣', 'bg-sky-50', 'Sushi'],
  [/(salmon|\btuna\b|\bfish\b|\bcod\b|tilapia|trout|sardine|თევზი|ორაგული|ტუნა)/i, '1f41f', '🐟', 'bg-sky-50', 'Fish'],
  [/(\begg\b|\beggs\b|omelet|omelette|scramble|კვერცხი|ომლეტი)/i, '1f373', '🍳', 'bg-yellow-50', 'Eggs'],
  [/(salad|greens|lettuce|spinach|arugula|\bkale\b|caesar|cucumber|broccoli|\bveg\b|veggie|vegetable|სალათი|ფხალი|ბროკოლი|კიტრი|პომიდორი)/i, '1f957', '🥗', 'bg-emerald-50', 'Salad'],
  [/(carrot|სტაფილო)/i, '1f955', '🥕', 'bg-orange-50', 'Carrot'],
  [/(avocado|\bguac\b|ავოკადო)/i, '1f951', '🥑', 'bg-emerald-50', 'Avocado'],
  [/(ice\s*cream|gelato|sorbet|sundae|froyo|ნაყინი)/i, '1f368', '🍨', 'bg-pink-50', 'Ice Cream'],
  [/(\bcake\b|cheesecake|brownie|cupcake|dessert|pastry|\bpie\b|tiramisu|ჩიზქეიქი|ტორტი|ნამცხვარი)/i, '1f370', '🍰', 'bg-pink-50', 'Dessert'],
  [/(cookie|biscuit|oreo|ორცხობილა)/i, '1f36a', '🍪', 'bg-amber-50', 'Cookie'],
  [/(donut|doughnut|დონატი)/i, '1f369', '🍩', 'bg-pink-50', 'Donut'],
  [/(chocolate|cocoa|fudge|შოკოლადი)/i, '1f36b', '🍫', 'bg-amber-50', 'Chocolate'],
  [/(honey|maple\s*syrup|syrup|თაფლი)/i, '1f36f', '🍯', 'bg-amber-50', 'Honey'],
  [/(peanut|almond|walnut|cashew|nut\s*butter|pistachio|\bnuts\b|ჩურჩხელა|თხილი|ნიგოზი)/i, '1f95c', '🥜', 'bg-amber-50', 'Nuts'],
  [/(lobiani|ლობიანი|stuffed|pita\s*pocket|\bgyro\b)/i, '1f959', '🥙', 'bg-amber-50', 'Stuffed Flatbread'],
  [/(lavash|ლავაში|flatbread|\bnaan\b|tortilla|\broti\b|khachapuri|ხაჭაპური|\bpita\b)/i, '1fad3', '🫓', 'bg-amber-50', 'Flatbread'],
  [/(pizza|პიცა)/i, '1f355', '🍕', 'bg-orange-50', 'Pizza'],
  [/(pasta|spaghetti|noodle|ramen|penne|macaroni|lasagna|fettuccine|fusilli|პასტა|მაკარონი)/i, '1f35d', '🍝', 'bg-amber-50', 'Pasta'],
  [/(\brice\b|risotto|quinoa|jasmine|basmati|ბრინჯი)/i, '1f35a', '🍚', 'bg-slate-100', 'Rice'],
  [/(khinkali|dumpling|ხინკალი|პელმენი|manti)/i, '1f95f', '🥟', 'bg-amber-50', 'Dumplings'],
  [/(\bsoup\b|\bstew\b|broth|chili|curry|lobio|chakapuli|ლობიო|ჩაქაფული|სუპი|ბორშჩი)/i, '1f372', '🍲', 'bg-orange-50', 'Stew'],
  [/(taco|burrito|quesadilla|\bwrap\b|შაურმა|ტაკო|shawarma)/i, '1f32f', '🌯', 'bg-amber-50', 'Wrap'],
  [/(sandwich|\bsub\b|panini|სენდვიჩი|ბუტერბროდი)/i, '1f96a', '🥪', 'bg-amber-50', 'Sandwich'],
  [/(bread|toast|sourdough|bagel|baguette|\bbun\b|croissant|muffin|\bpuri\b|mchadi|პური|ჭადი|ტოსტი)/i, '1f35e', '🍞', 'bg-amber-50', 'Bread'],
  [/(pancake|waffle|ბლინი|ვაფლი)/i, '1f95e', '🥞', 'bg-amber-50', 'Pancakes'],
  [/(\boat\b|\boats\b|oatmeal|porridge|granola|cereal|muesli|შვრია|ფაფა)/i, '1f963', '🥣', 'bg-amber-50', 'Oats'],
  [/(yogurt|yoghurt|skyr|kefir|\bmilk\b|matsoni|მაწონი|იოგურტი|რძე|კეფირი)/i, '1f95b', '🥛', 'bg-sky-50', 'Dairy'],
  [/(cheese|cheddar|mozzarella|feta|parmesan|sulguni|სულგუნი|ყველი|ხაჭო)/i, '1f9c0', '🧀', 'bg-yellow-50', 'Cheese'],
  [/(banana|ბანანი)/i, '1f34c', '🍌', 'bg-yellow-50', 'Banana'],
  [/(\bapple\b|ვაშლი)/i, '1f34e', '🍎', 'bg-rose-50', 'Apple'],
  [/(berry|berries|strawberry|blueberry|raspberry|blackberry|კენკრა|მარწყვი)/i, '1f353', '🍓', 'bg-rose-50', 'Berries'],
  [/(orange|mandarin|clementine|citrus|mango|ფორთოხალი)/i, '1f34a', '🍊', 'bg-orange-50', 'Citrus'],
  [/(potato|fries|sweet\s*potato|კარტოფილი)/i, '1f954', '🥔', 'bg-amber-50', 'Potato']
];

// Universal food symbol (🍴)
const UNIVERSAL_PLATE: VectorMatch = {
  code: '1f374',
  emoji: '🍴',
  bg: 'bg-slate-100',
  alt: 'Food'
};

const ART_CODE_FALLBACK: Record<string, VectorMatch> = {
  'ph-fish': { code: '1f41f', emoji: '🐟', bg: 'bg-sky-50', alt: 'Fish' },
  'ph-egg-crack': { code: '1f373', emoji: '🍳', bg: 'bg-yellow-50', alt: 'Eggs' },
  'ph-avocado': { code: '1f951', emoji: '🥑', bg: 'bg-emerald-50', alt: 'Avocado' },
  'ph-bread': { code: '1f35e', emoji: '🍞', bg: 'bg-amber-50', alt: 'Bread' },
  'ph-carrot': { code: '1f957', emoji: '🥗', bg: 'bg-emerald-50', alt: 'Salad' },
  'ph-coffee': { code: '2615', emoji: '☕', bg: 'bg-stone-100', alt: 'Coffee' },
  'ph-ice-cream': { code: '1f368', emoji: '🍨', bg: 'bg-pink-50', alt: 'Dessert' },
  'ph-pizza': { code: '1f355', emoji: '🍕', bg: 'bg-orange-50', alt: 'Pizza' },
  'ph-brandy': { code: '1f964', emoji: '🥤', bg: 'bg-blue-50', alt: 'Shake' },
  'ph-grains': { code: '1f963', emoji: '🥣', bg: 'bg-amber-50', alt: 'Grains' },
  'ph-bowl-food': { code: '1f372', emoji: '🍲', bg: 'bg-orange-50', alt: 'Meal' },
  'ph-fork-knife': UNIVERSAL_PLATE,
  'ph-cooking-pot': { code: '1f372', emoji: '🍲', bg: 'bg-rose-50', alt: 'Recipe' },
  'ph-package': UNIVERSAL_PLATE
};

export function resolveFoodVector(name?: string, art?: string): VectorMatch {
  if (name) {
    for (const [regex, code, emoji, bg, alt] of NAME_MATCHERS) {
      if (regex.test(name)) return { code, emoji, bg, alt };
    }
  }
  if (art && ART_CODE_FALLBACK[art]) {
    return ART_CODE_FALLBACK[art];
  }
  return UNIVERSAL_PLATE;
}

export function FoodBadge({
  art = 'ph-bowl-food',
  name,
  sizeClass = 'w-11 h-11',
  iconSize = 'text-[22px]'
}: FoodBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const vector = resolveFoodVector(name, art);

  if (!imgFailed) {
    const src = `https://fonts.gstatic.com/s/e/notoemoji/latest/${vector.code}/512.webp`;
    return (
      <div
        className={`${sizeClass} rounded-2xl ${vector.bg} flex items-center justify-center shrink-0 overflow-hidden p-1.5`}
      >
        <img
          src={src}
          alt={vector.alt}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain select-none pointer-events-none"
        />
      </div>
    );
  }

  // Fallback directly to the colored emoji character (never a grey outline icon)
  return (
    <div
      className={`${sizeClass} rounded-2xl ${vector.bg} flex items-center justify-center shrink-0 select-none`}
    >
      <span className={`${iconSize} leading-none`} role="img" aria-label={vector.alt}>
        {vector.emoji}
      </span>
    </div>
  );
}
