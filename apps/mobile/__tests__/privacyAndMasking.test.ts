import { getScopedMaskPersona, cleanFytroResponseText } from '@private-voices/shared'

describe('Scoped Masked Identity & Fytro Text Sanitizer', () => {
  test('getScopedMaskPersona is deterministic within the same user and scope', () => {
    const a1 = getScopedMaskPersona('user-123', 'community:tech')
    const a2 = getScopedMaskPersona('user-123', 'community:tech')
    expect(a1).toBe(a2)
    expect(a1).toMatch(/^[A-Za-z]+ [A-Za-z]+ #\d{2}$/)
  })

  test('getScopedMaskPersona rotates across different communities, threads, and users', () => {
    const commA = getScopedMaskPersona('user-123', 'community:tech')
    const commB = getScopedMaskPersona('user-123', 'community:design')
    const thread1 = getScopedMaskPersona('user-123', 'thread:post-1')
    const otherUser = getScopedMaskPersona('user-999', 'community:tech')

    expect(commA).not.toBe(commB)
    expect(commA).not.toBe(thread1)
    expect(commA).not.toBe(otherUser)
  })

  test('cleanFytroResponseText strips markdown headers and *** / ** / * stars', () => {
    const raw = `### Heading\n\n**Important:** Try ***this*** idea.\n* First item\n* Second item\n***\nDone.`
    const cleaned = cleanFytroResponseText(raw)

    expect(cleaned).not.toContain('*')
    expect(cleaned).not.toContain('#')
    expect(cleaned).toContain('Important: Try this idea.')
    expect(cleaned).toContain('• First item')
    expect(cleaned).toContain('• Second item')
  })
})
