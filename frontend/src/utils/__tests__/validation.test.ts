import { describe, expect, it } from 'vitest'
import {
  MESSAGES,
  PROJECT_MESSAGES,
  hasErrors,
  normalizeLabel,
  validateComment,
  validateEmail,
  validateProjectKey,
  validateTicket,
  validateTitle,
} from '@/utils/validation'

describe('validation (mirrors the API rules)', () => {
  it.each([
    ['', false],
    ['  ab  ', false],
    ['abc', true],
    ['x'.repeat(120), true],
    ['x'.repeat(121), false],
  ])('title %j valid: %s', (title, valid) => {
    expect(validateTitle(title)).toBe(valid ? undefined : MESSAGES.title)
  })

  it.each([
    ['maria@northwind.example', true],
    ['  maria@northwind.example  ', true],
    ['jon@studiomoss', false],
    ['not an email', false],
    ['a b@c.de', false],
    ['@c.de', false],
    [`${'a'.repeat(250)}@c.de`, false],
  ])('email %j valid: %s', (email, valid) => {
    expect(validateEmail(email)).toBe(valid ? undefined : 'Enter a valid email address.')
  })

  it('validates comments after trimming', () => {
    expect(validateComment('   ')).toBe(MESSAGES.comment)
    expect(validateComment('ok')).toBeUndefined()
    expect(validateComment('x'.repeat(2001))).toBe(MESSAGES.comment)
  })

  it('reports an error per invalid field and only for the fields given', () => {
    const errors = validateTicket({ title: '', description: 'Fine', customerName: ' ', customerEmail: 'bad' })
    expect(errors).toEqual({ title: MESSAGES.title, customerName: MESSAGES.customerName, customerEmail: MESSAGES.customerEmail })
    expect(hasErrors(errors)).toBe(true)
    expect(validateTicket({ title: 'Valid title', description: 'x' })).toEqual({})
  })
})

describe('normalizeLabel (same ASCII rule as the API)', () => {
  it.each([
    ['Mobile App', 'mobile-app'],
    ['v2', 'v2'],
    ['x²', null],
    ['vⅢ', null],
    ['𝐀b', null],
    ['İstanbul', null],
    ['café', null],
  ])('%j becomes %j', (typed, stored) => {
    expect(normalizeLabel(typed)).toBe(stored)
  })
})

describe('project keys', () => {
  it('refuses ALL, which is the all-projects view, in any letter case', () => {
    expect(validateProjectKey('ALL')).toBe(PROJECT_MESSAGES.reservedKey)
    expect(validateProjectKey(' all ')).toBe(PROJECT_MESSAGES.reservedKey)
    expect(validateProjectKey('ALLY')).toBeUndefined()
    expect(validateProjectKey('b1')).toBe(PROJECT_MESSAGES.key)
  })
})
