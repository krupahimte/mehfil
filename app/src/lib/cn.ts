import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** shadcn's class helper: join conditional classes, later Tailwind utilities win. */
export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));
