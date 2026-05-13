export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env);
    } catch (err) {
      return errorPage(500, 'Internal Server Error', err.message);
    }
  },
};

async function handleRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  // Auth routes (unprotected)
  if (method === 'GET'  && path === '/admin/login') return loginPage(false);
  if (method === 'POST' && path === '/admin/login') return handleLogin(request, env);

  // Public routes (stub)
  if (method === 'GET' && path === '/') return errorPage(200, 'Coming Soon', 'Blog launching soon.');

  // Admin routes (protected)
  if (path.startsWith('/admin')) {
    const authError = checkAuth(request);
    if (authError) return authError;
    if (method === 'GET' && path === '/admin')         return errorPage(200, 'Admin', 'Dashboard coming soon.');
    if (method === 'GET' && path === '/admin/logout')  return handleLogout();
  }

  return errorPage(404, 'Not Found', 'The page you requested does not exist.');
}

// ── Auth ──────────────────────────────────────────────────────────────────────

function checkAuth(request) {
  const cookie = request.headers.get('Cookie') || '';
  const authenticated = cookie.split(';').some(c => c.trim() === 'session=authenticated');
  if (!authenticated) {
    return Response.redirect(new URL(request.url).origin + '/admin/login', 302);
  }
  return null;
}

async function handleLogin(request, env) {
  const form = await request.formData();
  const password = form.get('password') || '';
  if (password === env.ADMIN_PASSWORD) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: '/admin',
        'Set-Cookie': 'session=authenticated; HttpOnly; Secure; SameSite=Strict; Max-Age=86400; Path=/',
      },
    });
  }
  return loginPage(true);
}

function handleLogout() {
  return new Response(null, {
    status: 302,
    headers: {
      Location: '/admin/login',
      'Set-Cookie': 'session=; HttpOnly; Secure; SameSite=Strict; Max-Age=0; Path=/',
    },
  });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function html(strings, ...values) {
  return strings.reduce((out, str, i) => out + str + (i < values.length ? String(values[i] ?? '') : ''), '');
}

function escapeHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const SITE_URL    = 'https://blog.ballabotond.com';
const SITE_NAME   = 'Balla Botond';
const SITE_DESC   = 'On technology, collapse, and what comes after — long-form philosophical and technical writing by Balla Botond.';
const SITE_AUTHOR = 'Balla Botond';

function baseHead(title, { description = SITE_DESC, canonical = SITE_URL } = {}) {
  return html`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="author" content="${escapeHtml(SITE_AUTHOR)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <link rel="stylesheet" href="/static/style.css">
</head>
<body>`;
}

function siteHeader() {
  return html`
    <header class="site-header">
      <a href="/" class="site-name">Balla Botond</a>
      <span class="site-tagline">on technology, collapse, and what comes after</span>
    </header>
  `;
}

function siteFooter() {
  return html`
    <footer class="site-footer">
      <span>&copy; 2026 BALLA BOTOND</span>
      <a href="https://ballabotond.com" target="_blank" rel="noopener">BALLABOTOND.COM</a>
    </footer>
  `;
}

// ── Error Page ────────────────────────────────────────────────────────────────

function errorPage(status, title, detail) {
  const page = html`
${baseHead(title + ' — Balla Botond', {})}
${siteHeader()}
<div style="max-width:640px;margin:96px auto;padding:0 64px;text-align:center;">
  <h1 style="font-family:'Playfair Display',serif;font-size:36px;font-weight:700;margin-bottom:16px;">${escapeHtml(title)}</h1>
  <p style="font-family:'Cormorant Garamond',serif;font-size:18px;color:var(--ink-muted);margin-bottom:32px;">${escapeHtml(detail)}</p>
  <a href="/" class="btn">Go Home</a>
</div>
${siteFooter()}
</body>
</html>`;
  return new Response(page, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// ── Login Page ────────────────────────────────────────────────────────────────

function loginPage(error) {
  const page = html`
${baseHead('Login — Admin', {})}
<div class="login-page">
  <div class="login-box">
    <h1 class="login-title">Admin</h1>
    <p class="login-subtitle">Balla Botond &mdash; Blog</p>
    ${error ? `<div class="login-error">Incorrect password. Try again.</div>` : ''}
    <form method="POST" action="/admin/login">
      <div class="field-group">
        <label class="field-label" for="password">Password</label>
        <input type="password" name="password" id="password" autocomplete="current-password" autofocus>
      </div>
      <div style="margin-top:24px;">
        <button type="submit" class="btn btn-rust" style="width:100%;padding:14px;">Sign In</button>
      </div>
    </form>
  </div>
</div>
</body>
</html>`;
  return new Response(page, {
    status: error ? 401 : 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
