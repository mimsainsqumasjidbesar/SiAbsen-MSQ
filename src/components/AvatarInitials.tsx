import { getAvatarColor, getInitials } from '../lib/utils';

interface AvatarInitialsProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function AvatarInitials({ name, size = 'md', className = '' }: AvatarInitialsProps) {
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
        ? 'w-11 h-11 text-sm'
        : 'w-9 h-9 text-xs';
  const colorClass = getAvatarColor(name);

  return (
    <div
      className={`shrink-0 rounded-full flex items-center justify-center font-semibold select-none ${sizeClass} ${colorClass} ${className}`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}
