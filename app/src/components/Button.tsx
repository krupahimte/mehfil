// shadcn-style Button (cva variants), restyled to landing/'s .btn--fill / .btn--line: gold pill and hairline pill.
import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

const button = cva(
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-[background-color,box-shadow,transform] duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        fill: 'bg-accent text-accent-ink hover:bg-accent-2',
        line: 'text-ink shadow-[inset_0_0_0_1.5px_var(--color-ink-2)] hover:shadow-[inset_0_0_0_1.5px_var(--color-gold-line)]',
      },
      size: { md: 'h-12 px-6 text-[0.95rem]', sm: 'h-9 px-4 text-sm' },
    },
    defaultVariants: { variant: 'fill', size: 'md' },
  },
);

export function Button({ className, variant, size, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button>) {
  return <button type="button" className={cn(button({ variant, size }), className)} {...props} />;
}
