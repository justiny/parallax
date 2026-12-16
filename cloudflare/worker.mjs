import { createRemoteJWKSet, jwtVerify } from 'jose'

const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }
const deny = (code, text, extra = {}) =>
  new Response(text, { status: code, headers: { ...headers, ...extra } })
let certs, issuer

function permitted(email, allowed) {
  return (
    typeof email === 'string' &&
    email.includes('@') &&
    allowed.split(',').some((entry) => {
      const rule = entry.trim().toLowerCase()
      return rule.startsWith('@') && rule.length > 1
        ? email.toLowerCase().endsWith(rule)
        : email.toLowerCase() === rule
    })
  )
}

async function checkAccess(request, env) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!token) return false
  const origin = 'https://' + env.ACCESS_TEAM + '.cloudflareaccess.com'
  if (issuer !== origin) {
    certs = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', origin))
    issuer = origin
  }
  const { payload } = await jwtVerify(token, certs, {
    issuer: origin,
    audience: env.ACCESS_AUD,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'email'],
  })
  return permitted(payload.email, env.ALLOWED_EMAILS)
}

async function checkPassword(request, env) {
  const value = request.headers.get('Authorization')
  if (!value?.startsWith('Basic ')) return false
  const credential = atob(value.slice(6))
  const split = credential.indexOf(':')
  if (split < 1) return false
  const digest = (value) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  const [given, expected] = await Promise.all([
    digest(credential.slice(split + 1)),
    digest(env.SITE_PASSWORD),
  ])
  return (
    crypto.subtle.timingSafeEqual(given, expected) &&
    permitted(credential.slice(0, split), env.ALLOWED_EMAILS)
  )
}

export default {
  async fetch(request, env) {
    const access =
      env.AUTH_MODE === 'access' && /^[a-z0-9-]+$/.test(env.ACCESS_TEAM || '') && env.ACCESS_AUD
    const password = env.AUTH_MODE === 'password' && env.SITE_PASSWORD?.length >= 20
    if (!env.ALLOWED_EMAILS || (!access && !password))
      return deny(503, 'Private site. Access is not configured.')
    const authorized = await (access ? checkAccess(request, env) : checkPassword(request, env)).catch(
      () => false
    )
    if (!authorized)
      return password
        ? deny(401, 'Sign in with your email address and site password.', {
            'WWW-Authenticate': 'Basic realm="Parallax", charset="UTF-8"',
          })
        : deny(403, 'Cloudflare Access sign-in required.')
    const file = await env.ASSETS.fetch(request)
    const response = new Response(file.body, file)
    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
    return response
  },
}
