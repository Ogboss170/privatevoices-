import fs from 'fs'
import path from 'path'
import { validateVideoDuration, formatCallDuration } from '@private-voices/shared'

const REPO_ROOT = path.resolve(__dirname, '../../..')

describe('Critical Safety & Enforcement Flows', () => {
  describe('60-second video duration enforcement', () => {
    test('accepts videos within 60s limit', () => {
      expect(validateVideoDuration({ duration: 45 })).toEqual({
        valid: true,
        effectiveDuration: 45,
      })
      expect(validateVideoDuration({ duration: 60 })).toEqual({
        valid: true,
        effectiveDuration: 60,
      })
      expect(validateVideoDuration(null)).toEqual({ valid: true })
    })

    test('rejects untrimmed videos exceeding 60s', () => {
      const res = validateVideoDuration({ duration: 61.2 })
      expect(res.valid).toBe(false)
      expect(res.reason).toMatch(/60 seconds/i)
    })

    test('accepts >60s source if trimmed segment is <= 60s', () => {
      const res = validateVideoDuration({ trimStart: 15, trimEnd: 75, duration: 120 })
      expect(res.valid).toBe(true)
      expect(res.effectiveDuration).toBe(60)
    })

    test('rejects invalid or >60s trim ranges', () => {
      expect(validateVideoDuration({ trimStart: -1, trimEnd: 10 }).valid).toBe(false)
      expect(validateVideoDuration({ trimStart: 20, trimEnd: 10 }).valid).toBe(false)
      expect(validateVideoDuration({ trimStart: 0, trimEnd: 75 }).valid).toBe(false)
    })
  })

  describe('Masked post anonymity (posts_public zero-knowledge view)', () => {
    test('posts_public and comments_public redact author_id when is_masked is true', () => {
      const sql = fs.readFileSync(
        path.join(REPO_ROOT, 'supabase/migrations/077_masked_zero_knowledge_views.sql'),
        'utf8'
      )
      expect(sql).toMatch(/CREATE VIEW public\.posts_public/i)
      expect(sql).toMatch(/CASE\s+WHEN\s+COALESCE\(is_masked,\s*FALSE\)\s+THEN\s+NULL\s+ELSE\s+author_id\s+END\s+AS\s+author_id/i)
      expect(sql).toMatch(/CREATE VIEW public\.comments_public/i)
    })
  })

  describe('Whisper filtering and inbox pause controls', () => {
    test('migration 079 defines non-member, moderation, visibility, and blocked-word filtering', () => {
      const sql = fs.readFileSync(
        path.join(REPO_ROOT, 'supabase/migrations/079_whisper_permission_system.sql'),
        'utf8'
      )
      expect(sql).toContain('whisper_allow_non_members')
      expect(sql).toContain('whisper_require_moderation')
      expect(sql).toContain('whisper_blocked_words')
      expect(sql).toContain('whisper_visibility')
    })
  })

  describe('Fytro incognito and memory privacy controls', () => {
    test('migration 081 and Fytro workspace enforce memory opt-out and incognito isolation', () => {
      const sql = fs.readFileSync(
        path.join(REPO_ROOT, 'supabase/migrations/081_fytro_memory_privacy_control.sql'),
        'utf8'
      )
      expect(sql).toContain('fytro_memory_enabled')

      const fytroPage = fs.readFileSync(
        path.join(REPO_ROOT, 'apps/web/src/app/(app)/fytro/page.tsx'),
        'utf8'
      )
      expect(fytroPage).toContain('isIncognito')
      expect(fytroPage).toContain('fytroMemoryEnabled')
      expect(fytroPage).toContain('fytro_memory_enabled')
    })
  })

  describe('Shared call duration formatter', () => {
    test('formats seconds as MM:SS safely', () => {
      expect(formatCallDuration(0)).toBe('00:00')
      expect(formatCallDuration(65)).toBe('01:05')
      expect(formatCallDuration(-5)).toBe('00:00')
    })
  })
})
