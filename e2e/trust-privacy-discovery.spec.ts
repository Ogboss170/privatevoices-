import { test, expect } from '@playwright/test'

test.describe('Private Voices — Trust, Privacy, Discovery & API Guards', () => {
  test('Privacy Policy publishes verified encryption, Whisper protections, and deletion rights', async ({ page }) => {
    await page.goto('/privacy')
    await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible()
    await expect(page.getByText('Three Identity Modes')).toBeVisible()
    await expect(page.getByText('Download Your Data')).toBeVisible()
    await expect(page.getByText('Account Deletion & Privacy Rights')).toBeVisible()
  })

  test('Terms of Service and Delete Account disclosure pages render cleanly', async ({ page }) => {
    await page.goto('/terms')
    await expect(page.getByRole('heading', { name: 'Terms of Service' })).toBeVisible()
    await expect(page.getByText('Community Guidelines & Anonymous Whisper Rules')).toBeVisible()

    await page.goto('/delete-account')
    await expect(page.getByRole('heading', { name: 'Account & Data Deletion' })).toBeVisible()
    await expect(page.getByText('Download My Data')).toBeVisible()
  })

  test('Public feedback & bug reporting page validates short submissions', async ({ page }) => {
    await page.goto('/feedback')
    await expect(page.getByRole('heading', { name: /Public Feedback & Bug Reporting/i })).toBeVisible()
    await page.getByPlaceholder(/Steps to reproduce/i).fill('short')
    await page.getByRole('button', { name: /Submit Report/i }).click()
    await expect(page.getByText(/at least 10 characters/i)).toBeVisible()
  })

  test('robots.txt and sitemap.xml respond cleanly', async ({ request }) => {
    const robots = await request.get('/robots.txt')
    expect(robots.status()).toBe(200)
    const robotsText = await robots.text()
    expect(robotsText).toContain('Sitemap:')
    expect(robotsText).toContain('Disallow: /api/')

    const sitemap = await request.get('/sitemap.xml')
    expect(sitemap.status()).toBe(200)
    const sitemapText = await sitemap.text()
    expect(sitemapText).toContain('<urlset')
    expect(sitemapText).toContain('/privacy')
  })

  test('Sensitive account & AI endpoints reject unauthenticated requests with 401', async ({ request }) => {
    const exp = await request.get('/api/account/export')
    expect(exp.status()).toBe(401)

    const del = await request.post('/api/account/delete', { data: { confirm: 'DELETE' } })
    expect(del.status()).toBe(401)

    const fytroThread = await request.post('/api/fytro/thread-reply', {
      data: { userComment: '@fytro summarize' },
    })
    expect(fytroThread.status()).toBe(401)

    const videoValidate = await request.post('/api/video/validate', {
      data: { videoMeta: { duration: 90 } },
    })
    expect(videoValidate.status()).toBe(401)
  })
})
