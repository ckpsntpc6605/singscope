import type { ButtonHTMLAttributes } from 'react'
import { cn } from './cn'

type Variant = 'default' | 'primary' | 'link'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  /** Highlight a toggle that is on. */
  isActive?: boolean
}

const VARIANTS: Record<Variant, string> = {
  default: 'rounded-lg border border-line bg-surface px-3.5 py-2 hover:enabled:border-line-strong',
  primary: 'rounded-lg border border-accent bg-accent px-3.5 py-2 font-semibold text-on-accent hover:enabled:brightness-110',
  link: 'px-1.5 py-1 text-accent hover:enabled:underline',
}

export const buttonClass = (variant: Variant = 'default', isActive = false) =>
  cn(
    'cursor-pointer text-sm text-fg transition-colors disabled:cursor-default disabled:opacity-40',
    VARIANTS[variant],
    isActive && 'border-accent bg-selected',
  )

export const Button = ({ variant = 'default', isActive = false, className, type = 'button', ...props }: Props) => (
  <button type={type} className={cn(buttonClass(variant, isActive), className)} {...props} />
)
