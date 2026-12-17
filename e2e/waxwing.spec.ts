import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Download, type Page } from '@playwright/test'

const SAMPLE = Buffer.from(
  'Hello from Waxwing.\nA small test file for a very large promise: it never leaves the tab.\n',
  'utf8',
)
const SAMPLE_NAME = 'sample.txt'
const PASSPHRASE = 'waxwing-e2e-correct-horse-2026'

async function bytesOf(download: Download): Promise<Buffer> {
  const filePath = await download.path()
  if (!filePath) throw new Error('Playwright did not provide a download path')
  return readFile(filePath)
}

async function uploadSample(page: Page, name = SAMPLE_NAME, buffer = SAMPLE) {
  await page.getByTestId('file-input').setInputFiles({ name, mimeType: 'text/plain', buffer })
}

async function encryptWithPassphrase(page: Page): Promise<Buffer> {
  await uploadSample(page)
  await page.getByTestId('passphrase-input').fill(PASSPHRASE)
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe(`${SAMPLE_NAME}.age`)
  const encrypted = await bytesOf(download)
  expect(encrypted.subarray(0, 22).toString()).toBe('age-encryption.org/v1\n')
  await expect(page.getByRole('heading', { name: 'Sealed and downloaded.' })).toBeVisible()
  return encrypted
}

/** A syntactically valid age v1 header that asks for an excessive scrypt logN. */
function hostileScryptHeader(logN = 20): Buffer {
  const salt = Buffer.alloc(16).toString('base64').replace(/=+$/, '')
  const body = Buffer.alloc(32).toString('base64').replace(/=+$/, '')
  const mac = Buffer.alloc(32).toString('base64').replace(/=+$/, '')
  return Buffer.from(`age-encryption.org/v1\n-> scrypt ${salt} ${logN}\n${body}\n--- ${mac}\n`)
}

test('passphrase round trip stays byte-identical and makes no external requests', async ({
  page,
  context,
}) => {
  const requests: string[] = []
  const consoleErrors: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))

  await page.goto('/')
  await expect(page).toHaveTitle(/Post-Quantum File Encryption in Your Browser/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Seal it')

  // Exercise the actual dragenter/dragover/drop event path with a real DataTransfer.
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File(['dropped content'], 'dropped.txt', { type: 'text/plain' }))
    const dropzone = document.querySelector('.dropzone')
    if (!dropzone) throw new Error('dropzone missing')
    for (const name of ['dragenter', 'dragover', 'drop']) {
      dropzone.dispatchEvent(new DragEvent(name, { bubbles: true, cancelable: true, dataTransfer }))
    }
  })
  await expect(page.locator('.file-card__name')).toHaveText('dropped.txt')

  const encrypted = await encryptWithPassphrase(page)

  await page.getByRole('tab', { name: 'Decrypt' }).click()
  await page.getByTestId('file-input').setInputFiles({
    name: `${SAMPLE_NAME}.age`,
    mimeType: 'application/octet-stream',
    buffer: encrypted,
  })
  await page.getByTestId('passphrase-input').fill(PASSPHRASE)

  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe(SAMPLE_NAME)
  expect(Buffer.compare(await bytesOf(download), SAMPLE)).toBe(0)
  await expect(page.getByRole('heading', { name: 'Opened and downloaded.' })).toBeVisible()

  const origin = new URL(page.url()).origin
  expect(requests.every((url) => url.startsWith(origin))).toBe(true)
  expect(requests.some((url) => /umami|google-analytics|googletagmanager/i.test(url))).toBe(false)
  expect(await context.cookies()).toHaveLength(0)
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
  expect(consoleErrors).toEqual([])
})

test('a .age file auto-switches to Decrypt; a wrong passphrase gives a friendly error', async ({
  page,
}) => {
  await page.goto('/')
  // First make an encrypted file in this tab so the test stays self-contained.
  const encrypted = await encryptWithPassphrase(page) // ends in the success view
  await page.getByRole('button', { name: 'Seal another file' }).click()

  // A passphrase typed for a new encryption must not carry over after the
  // automatic switch to Decrypt.
  await page.getByTestId('passphrase-input').fill('encrypt-only-passphrase-123')

  // Simulate dropping a ciphertext by setting the hidden file input while on Encrypt.
  await page.getByTestId('file-input').setInputFiles({
    name: `${SAMPLE_NAME}.age`,
    mimeType: 'application/octet-stream',
    buffer: encrypted,
  })

  await expect(page.getByRole('tab', { name: 'Decrypt' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('seal-notice')).toContainText('switched to Decrypt')
  await expect(page.getByTestId('passphrase-input')).toHaveValue('')

  await page.getByTestId('passphrase-input').fill('this-is-not-the-passphrase')
  await page.getByTestId('submit-button').click()
  await expect(page.getByTestId('seal-error')).toContainText('Couldn’t open this file')
  await expect(page.getByTestId('submit-button')).toBeEnabled()

  await page.getByTestId('passphrase-input').fill(PASSPHRASE)
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  const download = await downloadPromise
  expect(Buffer.compare(await bytesOf(download), SAMPLE)).toBe(0)
})

test('files are classified by age magic, not extension, so an .age-named plain file stays encryptable', async ({
  page,
}) => {
  await page.goto('/')
  await uploadSample(page, 'archive.age')

  // Plain content named .age must not auto-switch; it is a valid file to seal.
  await expect(page.getByRole('tab', { name: 'Encrypt' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.file-card__name')).toHaveText('archive.age')
  await page.getByTestId('passphrase-input').fill(PASSPHRASE)
  const encryptDownloadPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  const encryptDownload = await encryptDownloadPromise
  expect(encryptDownload.suggestedFilename()).toBe('archive.age.age')
  const encrypted = await bytesOf(encryptDownload)
  expect(encrypted.subarray(0, 22).toString()).toBe('age-encryption.org/v1\n')
  await expect(page.getByRole('heading', { name: 'Sealed and downloaded.' })).toBeVisible()

  // Conversely, real age ciphertext named .bin is recognised by content.
  await page.getByRole('button', { name: 'Seal another file' }).click()
  await page.getByTestId('file-input').setInputFiles({
    name: 'renamed.bin',
    mimeType: 'application/octet-stream',
    buffer: encrypted,
  })
  await expect(page.getByRole('tab', { name: 'Decrypt' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('seal-notice')).toContainText('switched to Decrypt')
  await page.getByTestId('passphrase-input').fill(PASSPHRASE)
  const decryptDownloadPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  const decryptDownload = await decryptDownloadPromise
  expect(decryptDownload.suggestedFilename()).toBe('renamed.bin.decrypted')
  expect(Buffer.compare(await bytesOf(decryptDownload), SAMPLE)).toBe(0)
})

test('hostile high-work-factor scrypt headers are rejected with a clear error', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('tab', { name: 'Decrypt' }).click()
  await page.getByTestId('file-input').setInputFiles({
    name: 'work-factor-20.age',
    mimeType: 'application/octet-stream',
    buffer: hostileScryptHeader(20),
  })
  await page.getByTestId('passphrase-input').fill(PASSPHRASE)
  await page.getByTestId('submit-button').click()
  await expect(page.getByTestId('seal-error')).toContainText('unusually memory-heavy decryption setting')
  await expect(page.getByTestId('submit-button')).toBeEnabled()
  await expect(page.getByRole('heading', { name: 'Opened and downloaded.' })).toHaveCount(0)
})

test('a new selection disables Submit until its content classification resolves', async ({
  page,
}) => {
  await page.goto('/')
  const encrypted = await encryptWithPassphrase(page)
  await page.getByRole('button', { name: 'Seal another file' }).click()

  // Leave an uploadable file and passphrase armed in the form.
  await uploadSample(page, 'alpha.txt')
  await expect(page.locator('.file-card__name')).toHaveText('alpha.txt')
  await page.getByTestId('passphrase-input').fill(PASSPHRASE)
  await expect(page.getByTestId('submit-button')).toBeEnabled()

  // Artificially slow the 22-byte magic check so the transient state is
  // observable, then pick a ciphertext as the replacement file.
  await page.evaluate(() => {
    const originalText = Blob.prototype.text
    Blob.prototype.text = function (this: Blob) {
      const run = originalText.bind(this)
      if (this.size === 22) {
        return new Promise<string>((resolve, reject) => {
          window.setTimeout(() => {
            run().then(resolve, reject)
          }, 800)
        })
      }
      return run()
    }
  })
  const downloads: string[] = []
  page.on('download', (download) => downloads.push(download.suggestedFilename()))
  await page.getByTestId('file-input').setInputFiles({
    name: 'chosen-second.age',
    mimeType: 'application/octet-stream',
    buffer: encrypted,
  })

  // The old alpha.txt is still visible during the delay, but it must not be
  // possible to submit it in place of the newly picked file.
  await expect(page.getByTestId('submit-button')).toBeDisabled()
  await page.getByTestId('submit-button').evaluate((element) => {
    ;(element as HTMLButtonElement).click()
  })
  await page.waitForTimeout(200)
  expect(downloads).toEqual([])
  await expect(page.getByRole('heading', { name: 'Sealed and downloaded.' })).toHaveCount(0)

  // Once classification resolves, the ciphertext replaces the old file,
  // auto-switches to Decrypt and can be opened normally.
  await expect(page.getByRole('tab', { name: 'Decrypt' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.file-card__name')).toHaveText('chosen-second.age')
  await expect(page.getByTestId('submit-button')).toBeEnabled()
  await expect(page.getByTestId('passphrase-input')).toHaveValue('')
  expect(downloads).toEqual([])

  await page.getByTestId('passphrase-input').fill(PASSPHRASE)
  const decryptDownloadPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  expect(Buffer.compare(await bytesOf(await decryptDownloadPromise), SAMPLE)).toBe(0)
})

test('dropping several files uses the first and keeps the one-file notice visible', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File(['first file'], 'first.txt', { type: 'text/plain' }))
    dataTransfer.items.add(new File(['second file'], 'second.txt', { type: 'text/plain' }))
    const dropShell = document.querySelector('.drop-shell')
    if (!dropShell) throw new Error('drop shell missing')
    for (const name of ['dragenter', 'dragover', 'drop']) {
      dropShell.dispatchEvent(new DragEvent(name, { bubbles: true, cancelable: true, dataTransfer }))
    }
  })
  await expect(page.locator('.file-card__name')).toHaveText('first.txt')
  await expect(page.getByTestId('seal-notice')).toContainText('One file at a time')

  // Even when the first file is ciphertext and auto-switches tabs, the batch
  // notice is combined with the auto-switch notice rather than discarded.
  await page.goto('/')
  const ciphertext = Array.from(Buffer.from('age-encryption.org/v1\nnot-a-complete-file'))
  await page.evaluate((bytes: number[]) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(
      new File([new Uint8Array(bytes)], 'cipher.age', { type: 'application/octet-stream' }),
    )
    dataTransfer.items.add(new File(['second file'], 'second.txt', { type: 'text/plain' }))
    const dropShell = document.querySelector('.drop-shell')
    if (!dropShell) throw new Error('drop shell missing')
    for (const name of ['dragenter', 'dragover', 'drop']) {
      dropShell.dispatchEvent(new DragEvent(name, { bubbles: true, cancelable: true, dataTransfer }))
    }
  }, ciphertext)
  await expect(page.getByRole('tab', { name: 'Decrypt' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.file-card__name')).toHaveText('cipher.age')
  const notice = page.getByTestId('seal-notice')
  await expect(notice).toContainText('Sealed file detected — switched to Decrypt.')
  await expect(notice).toContainText('One file at a time — using the first one.')
})

test('hybrid post-quantum key flow: generate, download identity, encrypt, decrypt', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('radio', { name: 'Hybrid key' }).click()
  await page.getByRole('button', { name: 'Generate key pair' }).click()

  await expect(page.getByTestId('public-key-value')).toBeVisible()
  const recipient = await page.getByTestId('public-key-value').inputValue()
  const identity = await page.getByTestId('secret-key-value').inputValue()
  expect(recipient.startsWith('age1pq1')).toBe(true)
  expect(recipient.length).toBeGreaterThan(1000)
  expect(identity.startsWith('AGE-SECRET-KEY-PQ-1')).toBe(true)

  const identityDownloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download identity key' }).click()
  const identityDownload = await identityDownloadPromise
  expect(identityDownload.suggestedFilename()).toBe('waxwing-identity.txt')
  const identityFile = (await bytesOf(identityDownload)).toString('utf8')
  expect(identityFile).toContain(identity)
  expect(identityFile).toContain('KEEP THIS FILE SECRET')

  // The public key cannot be used until the user confirms they kept the identity key.
  await expect(page.getByTestId('use-public-key')).toBeDisabled()
  await page.getByTestId('key-saved-checkbox').check()
  await expect(page.getByTestId('use-public-key')).toBeEnabled()
  await page.getByTestId('use-public-key').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByTestId('recipient-input')).toHaveValue(recipient)
  await expect(page.getByTestId('recipient-input')).toBeFocused()

  await uploadSample(page)
  const encryptDownloadPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  const encrypted = await bytesOf(await encryptDownloadPromise)
  expect(encrypted.toString('utf8', 0, 60)).toContain('mlkem768x25519')
  await expect(page.getByRole('heading', { name: 'Sealed and downloaded.' })).toBeVisible()

  await page.getByRole('tab', { name: 'Decrypt' }).click()
  await page.getByRole('radio', { name: 'Identity key' }).click()
  await page.getByTestId('file-input').setInputFiles({
    name: `${SAMPLE_NAME}.age`,
    mimeType: 'application/octet-stream',
    buffer: encrypted,
  })
  await page.getByRole('button', { name: 'Use key from this session' }).click()
  expect(await page.getByTestId('identity-input').inputValue()).toBe(identity)

  const decryptDownloadPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  const decrypted = await bytesOf(await decryptDownloadPromise)
  expect(Buffer.compare(decrypted, SAMPLE)).toBe(0)
  await expect(page.getByRole('heading', { name: 'Opened and downloaded.' })).toBeVisible()
})

test('input validation blocks weak passphrases and malformed recipients before any worker job', async ({
  page,
}) => {
  await page.goto('/')
  await uploadSample(page)
  await page.getByTestId('passphrase-input').fill('short')
  await page.getByTestId('submit-button').click()
  await expect(page.getByTestId('seal-error')).toContainText('at least 10 characters')

  // Ten raw code points that are mostly padding are not ten characters of
  // passphrase. The UI uses the same validator as the exported helper.
  await page.getByTestId('passphrase-input').fill('abc       ')
  await page.getByTestId('submit-button').click()
  await expect(page.getByTestId('seal-error')).toContainText('at least 10 characters')
  await expect(page.getByTestId('file-input')).toBeAttached()

  await page.getByRole('radio', { name: 'Hybrid key' }).click()
  await page.getByTestId('recipient-input').fill('definitely not a recipient')
  await page.getByTestId('submit-button').click()
  await expect(page.getByTestId('seal-error')).toContainText('doesn’t look like a hybrid public key')
  await expect(page.getByTestId('file-input')).toBeAttached()
})

test('identity file import works for hybrid decryption', async ({ page }) => {
  // Produce a hybrid file and identity in the browser (the download path is the export).
  await page.goto('/')
  await page.getByRole('radio', { name: 'Hybrid key' }).click()
  await page.getByRole('button', { name: 'Generate key pair' }).click()
  await expect(page.getByTestId('public-key-value')).toBeVisible()
  const identityDownloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download identity key' }).click()
  const identityBuffer = await bytesOf(await identityDownloadPromise)

  await page.getByTestId('key-saved-checkbox').check()
  await page.getByTestId('use-public-key').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await uploadSample(page)
  const encryptedPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  const encrypted = await bytesOf(await encryptedPromise)

  await page.getByRole('tab', { name: 'Decrypt' }).click()
  await page.getByRole('radio', { name: 'Identity key' }).click()
  await page.getByTestId('file-input').setInputFiles({
    name: 'opaque.bin',
    mimeType: 'application/octet-stream',
    buffer: encrypted,
  })
  await page.getByTestId('identity-file-input').setInputFiles({
    name: 'waxwing-identity.txt',
    mimeType: 'text/plain',
    buffer: identityBuffer,
  })
  await expect(page.getByTestId('seal-notice')).toContainText('Identity file loaded')
  expect((await page.getByTestId('identity-input').inputValue()).startsWith('AGE-SECRET-KEY-PQ-1')).toBe(true)

  const decryptedPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  expect(Buffer.compare(await bytesOf(await decryptedPromise), SAMPLE)).toBe(0)
})

test('Simplified Chinese page is complete and works', async ({ page }) => {
  await page.goto('/zh/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await expect(page).toHaveTitle(/浏览器端后量子文件加密/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('封好')
  await expect(page.locator('.trust-strip')).toContainText('在 GitHub 上完全开源')
  await expect(page.locator('.trust-strip')).toContainText('无 Umami 追踪')
  await expect(page.locator('.hero__description')).toContainText('无跟踪')

  await page.getByTestId('file-input').setInputFiles({
    name: '中文测试.txt',
    mimeType: 'text/plain',
    buffer: SAMPLE,
  })
  await page.getByTestId('passphrase-input').fill(PASSPHRASE)
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('submit-button').click()
  const encrypted = await bytesOf(await downloadPromise)
  expect(encrypted.toString('utf8', 0, 22)).toBe('age-encryption.org/v1\n')
  await expect(page.getByRole('heading', { name: '已封存并下载。' })).toBeVisible()

  // The visible language affordances are crawlable links back to English, and
  // the footer's hreflang/lang agree with the header (zh-CN, not zh).
  await expect(page.locator('.site-header').getByRole('link', { name: /English/ })).toHaveAttribute('href', '/')
  const footerLanguage = page.locator('.site-footer').getByRole('link', { name: 'English' })
  await expect(footerLanguage).toHaveAttribute('href', '/')
  await expect(footerLanguage).toHaveAttribute('hreflang', 'en')
  await expect(footerLanguage).toHaveAttribute('lang', 'en')
})

test('required trust statements are visible', async ({ page }) => {
  await page.goto('/')
  const strip = page.locator('.trust-strip')
  for (const text of [
    'Fully open source on GitHub',
    'No Google Ads',
    'No Umami tracking',
    'Hosted on Cloudflare Pages',
  ]) {
    await expect(strip.getByText(text, { exact: true })).toBeVisible()
  }
  await expect(page.locator('footer')).toContainText('No cookies. No analytics. No accounts.')
  const footerLanguage = page.locator('.site-footer').getByRole('link', { name: '中文' })
  await expect(footerLanguage).toHaveAttribute('href', '/zh/')
  await expect(footerLanguage).toHaveAttribute('hreflang', 'zh-CN')
  await expect(footerLanguage).toHaveAttribute('lang', 'zh-CN')
})

test('header links to the 996 Ninja project', async ({ page }) => {
  for (const [path, label] of [
    ['/', '996 Ninja — Opens in a new tab'],
    ['/zh/', '996 Ninja — 将在新标签页中打开'],
  ] as const) {
    await page.goto(path)
    const projectLink = page.locator('.site-header').getByRole('link', { name: label, exact: true })
    await expect(projectLink).toHaveAttribute('href', 'https://996.ninja/')
    await expect(projectLink).toHaveAttribute('target', '_blank')
    await expect(projectLink).toHaveAttribute('rel', 'noopener noreferrer')
  }
})

test('prerendered pages carry per-locale SEO, JSON-LD and discoverability files', async ({
  request,
}) => {
  let siteOrigin = ''
  for (const [path, lang, title] of [
    ['/', 'en', 'Waxwing — Post-Quantum File Encryption in Your Browser'],
    ['/zh/', 'zh-CN', 'Waxwing — 浏览器端后量子文件加密，文件不上传'],
  ] as const) {
    const response = await request.get(path)
    expect(response.status()).toBe(200)
    const html = await response.text()
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
    expect(canonical).toBeTruthy()
    siteOrigin ||= new URL(canonical!).origin
    expect(canonical).toBe(`${siteOrigin}${path}`)
    expect(html).toMatch(new RegExp(`<html lang="${lang}"`))
    expect(html).toContain(`<title>${title}</title>`)
    expect(html).toContain('rel="alternate" hreflang="en"')
    expect(html).toContain('rel="alternate" hreflang="zh-CN"')
    expect(html).toContain('property="og:image"')
    expect(html).toContain('<div id="root">')
    expect(html).toMatch(/<h1[^>]*>[\s\S]*?(Seal it|封好)/)
    expect(html).toContain('application/ld+json')
    expect((html.match(/<script type="application\/ld\+json">/g) ?? []).length).toBe(1)
    // FAQ answers must be in the initial HTML, not only after hydration.
    expect(html).toContain(path === '/' ? 'Does my file get uploaded to a server?' : '我的文件会被上传到服务器吗？')
  }

  const sitemap = await (await request.get('/sitemap.xml')).text()
  expect(sitemap).toContain(`${siteOrigin}/zh/`)
  expect(sitemap).toContain('hreflang="x-default"')
  expect(await (await request.get('/robots.txt')).text()).toContain(
    `Sitemap: ${siteOrigin}/sitemap.xml`,
  )
  expect((await request.get('/llms.txt')).ok()).toBe(true)
  expect((await request.get('/llms-full.txt')).ok()).toBe(true)
  expect((await request.get('/og-image.png')).ok()).toBe(true)
  expect((await request.get('/og-image-zh.png')).ok()).toBe(true)
})

test('accessibility: axe finds no WCAG A/AA violations on EN, ZH and key dialog', async ({
  page,
}) => {
  const failures: string[] = []
  for (const path of ['/', '/zh/']) {
    await page.goto(path)
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    failures.push(...result.violations.map((violation) => `${path}: ${violation.id} (${violation.nodes.length})`))
  }
  await page.goto('/')
  await page.getByRole('radio', { name: 'Hybrid key' }).click()
  await page.getByRole('button', { name: 'Generate key pair' }).click()
  await expect(page.getByTestId('public-key-value')).toBeVisible()
  await page.waitForTimeout(350)
  const dialogResult = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  failures.push(...dialogResult.violations.map((violation) => `dialog: ${violation.id} (${violation.nodes.length})`))
  expect(failures).toEqual([])
})

test('responsive layouts do not overflow horizontally', async ({ page }) => {
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1050 : 900 })
    for (const path of ['/', '/zh/']) {
      await page.goto(path)
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }))
      expect(metrics.scrollWidth, `${path} @ ${width}px`).toBeLessThanOrEqual(metrics.clientWidth + 1)
      const toolBox = await page.locator('.seal-tool').boundingBox()
      expect(toolBox, `${path} tool box @ ${width}px`).not.toBeNull()
      expect(toolBox!.x).toBeGreaterThanOrEqual(0)
      expect(toolBox!.x + toolBox!.width).toBeLessThanOrEqual(width + 1)
    }
  }
})

test('keyboard: method radios use arrow keys, dialog closes with Escape and returns focus', async ({
  page,
}) => {
  await page.goto('/')
  const passphraseRadio = page.getByRole('radio', { name: 'Passphrase' })
  await passphraseRadio.focus()
  await page.keyboard.press('ArrowRight')
  const hybridRadio = page.getByRole('radio', { name: 'Hybrid key' })
  await expect(hybridRadio).toHaveAttribute('aria-checked', 'true')
  await expect(hybridRadio).toBeFocused()

  await page.getByRole('button', { name: 'Generate key pair' }).click()
  await expect(page.getByTestId('public-key-value')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Generate key pair' })).toBeFocused()
})

test('key studio clears reveal and save confirmation state when reopened', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: 'Hybrid key' }).click()
  await page.getByRole('button', { name: 'Generate key pair' }).click()
  const secret = page.getByTestId('secret-key-value')
  await expect(secret).toHaveAttribute('type', 'password')
  await expect(page.getByTestId('key-saved-checkbox')).not.toBeChecked()

  await page.getByRole('button', { name: 'Reveal identity key' }).click()
  await expect(secret).toHaveAttribute('type', 'text')
  await page.getByTestId('key-saved-checkbox').check()
  await expect(page.getByTestId('use-public-key')).toBeEnabled()

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: 'Generate key pair' }).click()
  await expect(page.getByTestId('public-key-value')).toBeVisible()
  await expect(secret).toHaveAttribute('type', 'password')
  await expect(page.getByTestId('key-saved-checkbox')).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Download identity key' })).toBeVisible()
  await expect(page.getByTestId('use-public-key')).toBeDisabled()
})

test('using a key opened from the safety CTA fills and focuses the recipient field', async ({ page }) => {
  await page.goto('/')
  const safetyCta = page.locator('#key-safety').getByRole('button', { name: 'Make a hybrid key pair' })
  await safetyCta.scrollIntoViewIfNeeded()
  await safetyCta.click()
  await expect(page.getByTestId('public-key-value')).toBeVisible()
  const recipient = await page.getByTestId('public-key-value').inputValue()
  await page.getByTestId('key-saved-checkbox').check()
  await page.getByTestId('use-public-key').click()

  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('tab', { name: 'Encrypt' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('radio', { name: 'Hybrid key' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('recipient-input')).toHaveValue(recipient)
  await expect(page.getByTestId('recipient-input')).toBeFocused()
})
