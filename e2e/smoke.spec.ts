import { test, expect } from '@playwright/test'

/**
 * End-to-End Smoke Test Flow:
 * 1. Entry & Feed: Verify / redirects to /feed and renders Private Voices header + 3 feed tabs.
 * 2. Auth & Login Experience: Test form validation and error handling on login.
 * 3. Registration Flow: Test legal terms consent requirement and field validation.
 * 4. Public Feed & Protected Route Guards: Verify /feed is guest-accessible while /create and /inbox redirect to /login.
 */

test.describe('Private Voices — Production Smoke & Auth Loop Tests', () => {
  test('1. Entry redirects to /feed with Private Voices header and streamlined tabs', async ({ page }) => {
    await page.goto('/')
    await page.waitForURL('**/feed**')

    await expect(page.getByRole('link', { name: 'PRIVATE VOICES', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'For You' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Following' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Masked' })).toBeVisible()
  })

  test('2. Login page renders form fields and validates invalid login attempts', async ({ page }) => {
    await page.goto('/login')

    await expect(page.getByText('Welcome back')).toBeVisible()

    await page.locator('#email').fill('nonexistent_user@example.com')
    await page.locator('#password').fill('wrongpassword123')

    await page.getByRole('button', { name: 'Sign in', exact: true }).click()

    const errorMessage = page.locator('p.bg-red-50, p.text-red-600, div.bg-red-50').first()
    await expect(errorMessage).toBeVisible({ timeout: 15000 })
  })

  test('3. Registration enforces Terms Consent and field validation', async ({ page }) => {
    await page.goto('/register')

    await expect(page.getByRole('heading', { name: /Create your account/i })).toBeVisible()

    await page.locator('input[name="displayName"]').fill('Smoke Tester')
    await page.locator('input[name="username"]').fill('smoketest_usr')
    await page.locator('input[name="email"]').fill('smoketest@example.com')
    await page.locator('input[name="password"]').fill('Password@1234')

    const submitBtn = page.getByRole('button', { name: /Get Started|Creating account/i })
    await expect(submitBtn).toBeDisabled()

    const checkboxes = page.locator('input[type="checkbox"]')
    const count = await checkboxes.count()
    for (let i = 0; i < count; i++) {
      await checkboxes.nth(i).check()
    }

    await expect(submitBtn).toBeEnabled()
  })

  test('4. Public Feed & Route Guard: /feed is accessible to guests while /settings redirects to /login', async ({ page }) => {
    await page.goto('/feed')
    await expect(page.getByRole('link', { name: 'PRIVATE VOICES', exact: true })).toBeVisible()

    await page.goto('/settings')
    await page.waitForURL('**/login**')
    await expect(page.getByText('Welcome back')).toBeVisible()
  })

  test('5. Route Guard: Unauthenticated access to /create redirects to /login', async ({ page }) => {
    await page.goto('/create')
    await page.waitForURL('**/login**')
    await expect(page.getByText('Welcome back')).toBeVisible()
  })

  test('6. Route Guard: Unauthenticated access to /inbox redirects to /login', async ({ page }) => {
    await page.goto('/inbox')
    await page.waitForURL('**/login**')
    await expect(page.getByText('Welcome back')).toBeVisible()
  })
})
