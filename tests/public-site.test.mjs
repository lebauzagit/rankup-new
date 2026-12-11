import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { publicPagePath, publicPagePaths, publicPageUrl, siteOrigin, sitemapXml } from '../shared/utils/public-site.ts'

test('only public HTTPS origins are accepted outside local development', () => {
  assert.equal(siteOrigin('https://rankup.example/'), 'https://rankup.example')
  assert.equal(siteOrigin(''), '')
  for (const origin of ['http://rankup.example', 'http://localhost:3305', 'https://localhost', 'https://user:secret@rankup.example', 'https://rankup.example/base', 'https://rankup.example/?token=abc', 'https://rankup.example/#token', 'javascript:alert(1)']) {
    assert.throws(() => siteOrigin(origin), origin)
  }
  assert.equal(siteOrigin('http://localhost:3305', true), 'http://localhost:3305')
})

test('canonical URLs exclude tracking, private routes, removed pages and unknown documentation', () => {
  const origin = 'https://rankup.example'
  assert.equal(publicPageUrl(origin, '/about/'), origin + '/about')
  assert.equal(publicPageUrl('', '/'), undefined)
  for (const path of ['/account', '/classrooms/123', '/auth/invite?token=abc', '/blog', '/pricing', '/changelog', '/docs/getting-started/unknown', '//evil.example', '/?email=test@example.com']) {
    assert.equal(publicPagePath(path), undefined, path)
    assert.equal(publicPageUrl(origin, path), undefined, path)
  }
})

test('sitemap lists each approved page exactly once and covers the published guide', () => {
  const xml = sitemapXml('https://rankup.example')
  assert.equal((xml.match(/<loc>/g) || []).length, publicPagePaths.length)
  assert.equal(new Set(publicPagePaths).size, publicPagePaths.length)
  assert.doesNotMatch(xml, /localhost|\/login|\/signup|\/blog|\/pricing|\/changelog/)
  for (const file of readdirSync(new URL('../content/1.docs/1.getting-started/', import.meta.url)).filter(file => file.endsWith('.md'))) {
    const slug = file.replace(/^\d+\./, '').replace(/\.md$/, '')
    const path = '/docs/getting-started' + (slug === 'index' ? '' : '/' + slug)
    assert.ok(publicPagePaths.includes(path), 'Add the new guide page to the public sitemap: ' + path)
  }
})

test('template routes and their content are removed, not just hidden from navigation', () => {
  for (const path of ['app/pages/pricing.vue', 'app/pages/blog.vue', 'app/pages/blog', 'app/pages/changelog', 'content/2.pricing.yml', 'content/3.blog.yml', 'content/4.changelog.yml']) {
    assert.equal(existsSync(new URL('../' + path, import.meta.url)), false, path)
  }
})
