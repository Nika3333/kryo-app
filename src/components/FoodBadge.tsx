interface FoodBadgeProps {
  art?: string;
  sizeClass?: string;
  iconSize?: string;
}

export function FoodBadge({
  art = 'ph-bowl-food',
  sizeClass = 'w-11 h-11',
  iconSize = 'text-[22px]'
}: FoodBadgeProps) {
  return (
    <div
      className={`${sizeClass} rounded-2xl bg-gradient-to-br from-cobalt-soft to-white border-[1.5px] border-slate-200 flex items-center justify-center shrink-0 shadow-2xs text-cobalt`}
    >
      <i className={`ph-duotone ${art} ${iconSize}`} />
    </div>
  );
}
