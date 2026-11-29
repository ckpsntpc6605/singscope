import { describe, expect, it } from 'vitest'
import { cn } from './cn'

describe('cn', () => {
  it('skips empty values', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b')
  })

  it('lets the later class win on the same property', () => {
    expect(cn('px-3.5 py-2', 'px-0')).toBe('py-2 px-0')
    expect(cn('text-fg', 'text-accent')).toBe('text-accent')
    expect(cn('border-line', 'border-accent')).toBe('border-accent')
  })
})
