import { cn } from '@/lib/utils';

export function RhythmLogoMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'w-10 h-10 rounded-[12px] bg-forest flex items-center justify-center shrink-0',
        className
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 28 24" className="w-6 h-5" fill="none">
        <polyline
          points="2,12 7,12 9.5,6.5 12,17.5 14.5,4.5 17,19.5 19.5,12 26,12"
          stroke="var(--lime)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function PulseWaveGraphic({
  active = false,
  className,
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 240 44"
      className={cn('w-full h-11 overflow-visible', className)}
      fill="none"
      aria-hidden="true"
    >
      {active ? (
        <polyline
          points="0,22 42,22 52,12 62,32 72,22 108,22 118,8 128,36 138,22 178,22 186,15 194,29 202,22 240,22"
          stroke="var(--lime)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <polyline
          points="0,22 98,22 108,16 118,28 128,22 240,22"
          stroke="var(--forest-muted)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
