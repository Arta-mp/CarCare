import { describe, expect, it, beforeEach } from 'vitest'
import { lockScroll } from '../src/lib/scrollLock'

describe('scroll lock', () => {
  beforeEach(() => {
    ;(globalThis as unknown as { document: unknown }).document = { body: { style: { overflow: '' } } }
  })

  it('stays unlocked after overlapping sheets close (menu sheet hands off to a form sheet)', () => {
    const releaseMenu = lockScroll() // actions sheet opens
    const releaseForm = lockScroll() // form sheet opens while the menu is still exiting
    releaseMenu() // menu finishes its exit
    expect(document.body.style.overflow).toBe('hidden')
    releaseForm() // form closes
    expect(document.body.style.overflow).toBe('')
  })

  it('ignores a double release', () => {
    const a = lockScroll()
    const b = lockScroll()
    a()
    a()
    expect(document.body.style.overflow).toBe('hidden')
    b()
    expect(document.body.style.overflow).toBe('')
  })
})
