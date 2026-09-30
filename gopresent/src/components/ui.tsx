import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Tone = 'pink' | 'blue' | 'white' | 'ink' | 'green' | 'yellow';

const TONES: Record<Tone, string> = {
  pink: 'bg-pink text-white',
  blue: 'bg-blue text-white',
  white: 'bg-white text-ink',
  ink: 'bg-ink text-white',
  green: 'bg-green text-white',
  yellow: 'bg-yellow text-ink',
};

export function Btn({ tone = 'white', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return <button type="button" className={`brutal-btn inline-flex items-center justify-center gap-2 px-4 py-2 font-bold ${TONES[tone]} ${className}`} {...rest} />;
}

export function Card({ children, className = '', title, accent }: { children: ReactNode; className?: string; title?: ReactNode; accent?: string }) {
  return (
    <section className={`brutal p-5 ${className}`}>
      {title && (
        <h2 className="mb-4 flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em]" style={{ color: accent ?? 'var(--color-blue)' }}>
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

export function Chip({ children, tone = 'white', className = '' }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={`inline-flex items-center gap-1 border-2 border-black px-2 py-0.5 text-xs font-bold ${TONES[tone]} ${className}`}>{children}</span>;
}

export function scoreTone(v: number): string {
  if (v >= 80) return 'var(--color-green)';
  if (v >= 60) return 'var(--color-yellow)';
  return 'var(--color-red)';
}
