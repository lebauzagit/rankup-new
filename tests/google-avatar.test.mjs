import assert from 'node:assert/strict'
import { test } from 'node:test'
import { googlePhotoUrl, readGoogleAvatar } from '../server/utils/rankup-google-avatar.ts'

const identity = picture => [{ provider: 'google', identity_data: { picture } }]
const trusted = 'https://lh3.googleusercontent.com/a/example'
const sample = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])

test('uses only a Google identity and a trusted HTTPS photo URL', () => {
  assert.equal(googlePhotoUrl(identity(trusted))?.href, trusted)
  assert.equal(googlePhotoUrl([{ provider: 'email', identity_data: { picture: trusted } }]), null)
  for (const url of ['http://lh3.googleusercontent.com/a/', 'https://lh3.googleusercontent.com.example.test/a/', 'https://user@lh3.googleusercontent.com/a/', 'https://127.0.0.1/a/']) {
    assert.equal(googlePhotoUrl(identity(url)), null)
  }
})

test('checks the returned image and never follows redirects', async () => {
  const picture = await readGoogleAvatar(identity(trusted), async (url, options) => {
    assert.equal(url.href, trusted)
    assert.equal(options.redirect, 'error')
    return new Response(sample)
  })
  assert.deepEqual(picture, Buffer.from(sample))
  assert.equal(await readGoogleAvatar(identity(trusted), async () => new Response('<html>')), null)
  assert.equal(await readGoogleAvatar(identity(trusted), async () => new Response(sample, { headers: { 'content-length': '2000000' } })), null)
})
