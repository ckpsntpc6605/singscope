import { twMerge } from 'tailwind-merge'

/**
 * Join class names, skipping false, null and undefined.
 * When two classes set the same property (px-3.5 and px-0), the later one wins.
 */
export const cn = (...classes: (string | false | null | undefined)[]) => twMerge(classes.filter(Boolean).join(' '))
