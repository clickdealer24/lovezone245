import { Heart } from 'lucide-react';

interface BrandWordmarkProps {
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'light' | 'dark';
  className?: string;
}

const SIZE_MAP = {
  sm: { text: 'text-[1.12rem]', heart: 'h-3.5 w-3.5' },
  md: { text: 'text-[1.35rem]', heart: 'h-4.5 w-4.5' },
  lg: { text: 'text-[1.55rem]', heart: 'h-5 w-5' },
  xl: { text: 'text-[2.1rem]', heart: 'h-7 w-7' },
};

export function BrandWordmark({
  name,
  size = 'md',
  tone = 'light',
  className = '',
}: BrandWordmarkProps) {
  const displayName = name?.trim() || 'Love♡Zone';
  const colorClass = tone === 'dark' ? 'text-[#f45294]' : 'text-[#e84388]';
  const { text, heart } = SIZE_MAP[size];

  const parts = displayName.split('♡');
  const hasHeart = parts.length > 1;

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap font-serif font-extrabold leading-none tracking-[-0.02em] ${text} ${colorClass} ${className}`}
    >
      {hasHeart ? (
        <>
          {parts.map((part, idx) => (
            <span key={idx} className="inline-flex items-center">
              {part}
              {idx < parts.length - 1 && (
                <Heart
                  className={`mx-[0.06em] inline-block shrink-0 ${heart} fill-none`}
                  strokeWidth={2.6}
                  aria-hidden="true"
                />
              )}
            </span>
          ))}
        </>
      ) : (
        displayName
      )}
    </span>
  );
}
