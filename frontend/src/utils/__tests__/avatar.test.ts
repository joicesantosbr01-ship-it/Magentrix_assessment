import { describe, expect, it } from 'vitest'
import { avatarColour, initials } from '@/utils/avatar'

describe('avatar', () => {
  it('takes the first and last initial, or one for a single word', () => {
    expect(initials('Lena Fischer')).toBe('LF')
    expect(initials('  ana maria lima ')).toBe('AL')
    expect(initials('Émile')).toBe('É')
    expect(initials('')).toBe('')
  })

  it('gives an email the same colour whatever its case', () => {
    expect(avatarColour('Lena@Cargoline.eu')).toBe(avatarColour('lena@cargoline.eu'))
    expect(avatarColour('lena@cargoline.eu')).toMatch(/^#[0-9a-f]{6}$/)
  })
})
