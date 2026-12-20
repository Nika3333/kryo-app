import { useState } from 'react';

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

interface VectorMatch {
  code: string; // OpenMoji uppercase hex codepoint
  bg: string;
  alt: string;
}

// Cohesive OpenMoji flat colored vector illustrations (supports English + Georgian keywords)
const NAME_MATCHERS: Array<[RegExp, string, string, string]> = [
  [/(beef|steak|sirloin|ribeye|brisket|roast|veal|lamb|pork|bacon|meat|საქონლის|სტეიკი|მწვადი)/i, '1F969', 'bg-rose-50', 'Meat'],
  [/(burger|hamburger|cheeseburger|ბურგერი)/i, '1F354', 'bg-amber-50', 'Burger'],
  [/(hot\s*dog|sausage|სოსისი)/i, '1F32D', 'bg-orange-50', 'Sausage'],
  [/(chicken|poultry|turkey|wing|nugget|drumstick|ქათმის|საცივი)/i, '1F357', 'bg-amber-50', 'Poultry'],
  [/(shrimp|prawn|crab|lobster|კრევეტი)/i, '1F364', 'bg-orange-50', 'Seafood'],
  [/(sushi|maki|nigiri|სუში)/i, '1F363', 'bg-sky-50', 'Sushi'],
  [/(salmon|tuna|fish|cod|tilapia|trout|sardine|თევზი|ორაგული)/i, '1F41F', 'bg-sky-50', 'Fish'],
  [/(egg|eggs|omelet|omelette|scramble|კვერცხი|ომლეტი)/i, '1F373', 'bg-yellow-50', 'Eggs'],
  [/(salad|greens|lettuce|spinach|arugula|kale|caesar|cucumber|broccoli|veg|veggie|vegetable|სალათი|ფხალი|ბროკოლი)/i, '1F957', 'bg-emerald-50', 'Salad'],
  [/(carrot|სტაფილო)/i, '1F955', 'bg-orange-50', 'Carrot'],
  [/(avocado|guac|ავოკადო)/i, '1F951', 'bg-emerald-50', 'Avocado'],
  [/(ice\s*cream|gelato|sorbet|sundae|froyo|ნაყინი)/i, '1F368', 'bg-pink-50', 'Ice Cream'],
  [/(cake|cheesecake|brownie|cupcake|dessert|pastry|pie|tiramisu|ჩიზქეიქი|ტორტი|ნამცხვარი)/i, '1F370', 'bg-pink-50', 'Dessert'],
  [/(cookie|biscuit|oreo|ორცხობილა)/i, '1F36A', 'bg-amber-50', 'Cookie'],
  [/(donut|doughnut|დონატი)/i, '1F369', 'bg-pink-50', 'Donut'],
  [/(chocolate|cocoa|fudge|შოკოლადი)/i, '1F36B', 'bg-amber-50', 'Chocolate'],
  [/(honey|maple\s*syrup|syrup|თაფლი)/i, '1F36F', 'bg-amber-50', 'Honey'],
  [/(peanut|almond|walnut|cashew|nut\s*butter|pistachio|nuts|ჩურჩხელა|თხილი|ნიგოზი)/i, '1F95C', 'bg-amber-50', 'Nuts'],
  [/(pizza|flatbread|khachapuri|ხაჭაპური|პიცა)/i, '1F355', 'bg-orange-50', 'Flatbread'],
  [/(pasta|spaghetti|noodle|ramen|penne|macaroni|lasagna|fettuccine|fusilli|პასტა|მაკარონი)/i, '1F35D', 'bg-amber-50', 'Pasta'],
  [/(rice|risotto|quinoa|jasmine|basmati|ბრინჯი)/i, '1F35A', 'bg-slate-100', 'Rice'],
  [/(khinkali|dumpling|ხინკალი)/i, '1F95F', 'bg-amber-50', 'Dumplings'],
  [/(soup|stew|broth|chili|curry|lobio|chakapuli|ლობიო|ჩაქაფული|სუპი)/i, '1F372', 'bg-orange-50', 'Stew'],
  [/(taco|burrito|quesadilla|wrap|შაურმა|ტაკო)/i, '1F32F', 'bg-amber-50', 'Wrap'],
  [/(sandwich|sub|panini|სენდვიჩი)/i, '1F96A', 'bg-amber-50', 'Sandwich'],
  [/(bread|toast|sourdough|bagel|baguette|bun|croissant|muffin|puri|lobiani|mchadi|პური|ლობიანი|ჭადი)/i, '1F35E', 'bg-amber-50', 'Bread'],
  [/(pancake|waffle|ბლინი|ვაფლი)/i, '1F95E', 'bg-amber-50', 'Pancakes'],
  [/(oat|oats|oatmeal|porridge|granola|cereal|muesli|შვრია)/i, '1F963', 'bg-amber-50', 'Oats'],
  [/(yogurt|yoghurt|skyr|kefir|milk|matsoni|მაწონი|იოგურტი|რძე)/i, '1F95B', 'bg-sky-50', 'Dairy'],
  [/(cheese|cheddar|mozzarella|feta|parmesan|sulguni|სულგუნი|ყველი)/i, '1F9C0', 'bg-yellow-50', 'Cheese'],
  [/(banana|ბანანი)/i, '1F34C', 'bg-yellow-50', 'Banana'],
  [/(apple|ვაშლი)/i, '1F34E', 'bg-rose-50', 'Apple'],
  [/(berry|berries|strawberry|blueberry|raspberry|blackberry|კენკრა|მარწყვი)/i, '1F353', 'bg-rose-50', 'Berries'],
  [/(orange|mandarin|clementine|citrus|mango|ფორთოხალი)/i, '1F34A', 'bg-orange-50', 'Citrus'],
  [/(potato|fries|sweet\s*potato|კარტოფილი)/i, '1F954', 'bg-amber-50', 'Potato'],
  [/(coffee|espresso|latte|cappuccino|americano|cold\s*brew|mocha|ყავა)/i, '2615', 'bg-stone-100', 'Coffee'],
  [/(matcha|tea|chai|ჩაი)/i, '1F375', 'bg-emerald-50', 'Tea'],
  [/(shake|smoothie|whey|protein|juice|შეიკი|პროტეინი)/i, '1F964', 'bg-blue-50', 'Shake'],
  [/(water|წყალი)/i, '1F4A7', 'bg-sky-50', 'Water']
];

const ART_CODE_FALLBACK: Record<string, VectorMatch> = {
  'ph-fish': { code: '1F41F', bg: 'bg-sky-50', alt: 'Fish' },
  'ph-egg-crack': { code: '1F373', bg: 'bg-yellow-50', alt: 'Eggs' },
  'ph-avocado': { code: '1F951', bg: 'bg-emerald-50', alt: 'Avocado' },
  'ph-bread': { code: '1F35E', bg: 'bg-amber-50', alt: 'Bread' },
  'ph-carrot': { code: '1F957', bg: 'bg-emerald-50', alt: 'Salad' },
  'ph-coffee': { code: '2615', bg: 'bg-stone-100', alt: 'Coffee' },
  'ph-ice-cream': { code: '1F368', bg: 'bg-pink-50', alt: 'Dessert' },
  'ph-pizza': { code: '1F355', bg: 'bg-orange-50', alt: 'Pizza' },
  'ph-brandy': { code: '1F964', bg: 'bg-blue-50', alt: 'Shake' },
  'ph-grains': { code: '1F963', bg: 'bg-amber-50', alt: 'Grains' },
  'ph-bowl-food': { code: '1F372', bg: 'bg-orange-50', alt: 'Meal' },
  'ph-fork-knife': { code: '1F37D', bg: 'bg-slate-100', alt: 'Dish' },
  'ph-cooking-pot': { code: '1F372', bg: 'bg-rose-50', alt: 'Recipe' }
};

export function resolveFoodVector(name?: string, art?: string): VectorMatch | null {
  if (name) {
    for (const [regex, code, bg, alt] of NAME_MATCHERS) {
      if (regex.test(name)) return { code, bg, alt };
    }
  }
  if (art && ART_CODE_FALLBACK[art]) {
    return ART_CODE_FALLBACK[art];
  }
  return null;
}

export function FoodBadge({
  art = 'ph-bowl-food',
  name,
  sizeClass = 'w-11 h-11',
  iconSize = 'text-[22px]'
}: FoodBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const vector = resolveFoodVector(name, art);

  if (vector && !imgFailed) {
    // Crisp high-res 512px Google Noto illustrated food art (lowercase hex code)
    const notoCode = vector.code.toLowerCase();
    const src = `https://fonts.gstatic.com/s/e/notoemoji/latest/${notoCode}/512.webp`;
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

  const tone = ART_STYLES[art] || 'bg-blue-50 text-blue-600';
  return (
    <div className={`${sizeClass} rounded-2xl ${tone} flex items-center justify-center shrink-0`}>
      <i className={`ph-duotone ${art} ${iconSize}`} />
    </div>
  );
}
