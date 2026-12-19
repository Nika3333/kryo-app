interface FoodBadgeProps {
  art?: string;
  sizeClass?: string;
  iconSize?: string;
}

const ART_STYLES: Record<string, string> = {
  'ph-fork-knife': 'bg-violet-50 text-violet-600',
  'ph-fish': 'bg-sky-50 text-sky-600',
  'ph-avocado': 'bg-emerald-50 text-emerald-600',
  'ph-grains': 'bg-amber-50 text-amber-500',
  'ph-bowl-food': 'bg-orange-50 text-orange-500',
  'ph-egg-crack': 'bg-yellow-50 text-amber-600',
  'ph-ice-cream': 'bg-indigo-50 text-indigo-500',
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

export function FoodBadge({
  art = 'ph-bowl-food',
  sizeClass = 'w-11 h-11',
  iconSize = 'text-[22px]'
}: FoodBadgeProps) {
  const tone = ART_STYLES[art] || 'bg-blue-50 text-blue-600';
  return (
    <div className={`${sizeClass} rounded-2xl ${tone} flex items-center justify-center shrink-0`}>
      <i className={`ph-duotone ${art} ${iconSize}`} />
    </div>
  );
}
