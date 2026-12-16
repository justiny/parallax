import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import worker from './worker.mjs'

test('Access rejects missing, invalid, expired and unauthorized identities', async (t) => {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const iss = 'https://test-team.cloudflareaccess.com'
  const env = {
    AUTH_MODE: 'access',
    ACCESS_TEAM: 'test-team',
    ACCESS_AUD: 'parallax-test',
    ALLOWED_EMAILS: 'viewer@example.invalid',
    ASSETS: { fetch: () => new Response('authorized') },
  }
  const key = await exportJWK(publicKey)
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(String(url), iss + '/cdn-cgi/access/certs')
    return Response.json({ keys: [{ ...key, kid: 'key1' }] })
  })
  const token = (payload = {}) =>
    new SignJWT({
      iss,
      aud: env.ACCESS_AUD,
      email: env.ALLOWED_EMAILS,
      exp: Math.floor(Date.now() / 1000) + 100,
      ...payload,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'key1' })
      .sign(privateKey)
  const check = async (jwt, settings = env) =>
    (
      await worker.fetch(
        new Request('https://example.invalid/maps/alps.png', {
          headers: { 'Cf-Access-Jwt-Assertion': jwt },
        }),
        settings
      )
    ).status
  assert.equal(await check('', {}), 503)
  assert.equal(await check(''), 403)
  assert.equal(await check('invalid'), 403)
  for (const payload of [
    { aud: 'other' },
    { iss: 'https://example.invalid' },
    { exp: 1 },
    { email: 'another@example.invalid' },
  ]) {
    assert.equal(await check(await token(payload)), 403)
  }
  assert.equal(await check(await token()), 200)
})
