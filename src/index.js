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

  // Media proxy
  if (method === 'GET' && path.startsWith('/media/')) return serveMedia(path.slice(7), env);

  // Static assets
  if (method === 'GET' && path === '/static/style.css') return serveCSS(env);
  if (method === 'GET' && path === '/static/editor.js')  return serveEditorJS(env);
  if (method === 'GET' && path === '/favicon.svg')       return serveFavicon();

  // SEO
  if (method === 'GET' && path === '/sitemap.xml') return sitemapXml(env);
  if (method === 'GET' && path === '/robots.txt')  return robotsTxt();

  // Public routes
  if (method === 'GET' && path === '/') return homePage(env);
  if (method === 'GET' && path.startsWith('/')) {
    const slug = path.slice(1);
    if (!slug.startsWith('admin') && !slug.startsWith('media')) return postPage(slug, env, request);
  }

  // Admin routes (protected)
  if (path.startsWith('/admin')) {
    const authError = checkAuth(request);
    if (authError) return authError;
    if (method === 'GET'  && path === '/admin')                   return adminDashboard(env);
    if (method === 'GET'  && path === '/admin/new')               return editorPage(null, env);
    if (method === 'GET'  && path.startsWith('/admin/edit/'))     return editorPage(path.replace('/admin/edit/', ''), env);
    if (method === 'POST' && path === '/admin/save')              return handleSave(request, env);
    if (method === 'POST' && path === '/admin/upload')            return handleUpload(request, env);
    if (method === 'POST' && path.startsWith('/admin/delete/'))   return handleDelete(path.replace('/admin/delete/', ''), env);
    if (method === 'GET'  && path === '/admin/logout')            return handleLogout();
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

// ── Static files ──────────────────────────────────────────────────────────────

function serveFavicon() {
  return new Response(FAVICON_SVG, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=604800',
    },
  });
}

async function serveCSS() {
  const css = await fetchStaticFile('style.css');
  return new Response(css, {
    headers: { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}

async function serveEditorJS() {
  const js = await fetchStaticFile('editor.js');
  return new Response(js, {
    headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}

async function fetchStaticFile(name) {
  if (name === 'style.css') return CSS_CONTENT;
  if (name === 'editor.js')  return EDITOR_JS_CONTENT;
  return '';
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(dt) {
  if (!dt) return '';
  const d = new Date(dt);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
}

function stripHtml(html) {
  return (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function excerpt(html, maxLen = 160) {
  const text = stripHtml(html);
  if (text.length <= maxLen) return text;
  return text.slice(0, text.lastIndexOf(' ', maxLen)) + '…';
}

function calcReadTime(html) {
  const words = stripHtml(html).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function slugify(title) {
  return title.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function renderTags(tags) {
  if (!tags) return '';
  return tags.split(',').map(t => t.trim()).filter(Boolean)
    .map(t => `<span>${escapeHtml(t)}</span>`).join('');
}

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

function baseHead(title, { description = SITE_DESC, canonical = SITE_URL, ogType = 'website', ogImage = '', lang = 'en', extra = '', jsonLd = '' } = {}) {
  const ogImg = ogImage || `${SITE_URL}/favicon.svg`;
  return html`<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="author" content="${escapeHtml(SITE_AUTHOR)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">

  <!-- Open Graph -->
  <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">
  <meta property="og:type" content="${escapeHtml(ogType)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:image" content="${escapeHtml(ogImg)}">
  <meta property="og:locale" content="${lang === 'hu' ? 'hu_HU' : 'en_US'}">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(ogImg)}">

  <link rel="stylesheet" href="/static/style.css">
  ${extra}
  ${jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : ''}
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

// ── Public: Homepage ──────────────────────────────────────────────────────────

async function homePage(env) {
  let posts;
  try {
    const result = await env.DB.prepare(
      `SELECT id, slug, title, subtitle, cover_url, tags, lang, read_time, created_at
       FROM posts WHERE status = 'published' ORDER BY created_at DESC`
    ).all();
    posts = result.results || [];
  } catch (e) {
    return errorPage(500, 'Database Error', e.message);
  }

  const postCards = posts.length === 0
    ? `<div class="empty-state">Nothing published yet.</div>`
    : posts.map(post => {
        const tagSpans = renderTags(post.tags);
        const thumb = post.cover_url
          ? `<img class="post-thumbnail" src="${escapeHtml(post.cover_url)}" alt="" loading="lazy">`
          : '';
        return html`
        <li class="post-card">
          <a href="/${escapeHtml(post.slug)}">
            <div class="post-card-content">
              ${tagSpans ? `<div class="post-tags">${tagSpans}</div>` : ''}
              <h2 class="post-title">${escapeHtml(post.title)}</h2>
              ${post.subtitle ? `<p class="post-subtitle">${escapeHtml(post.subtitle)}</p>` : ''}
              <div class="post-meta">${formatDate(post.created_at)}${post.read_time ? ` &middot; ${post.read_time} MIN READ` : ''}</div>
            </div>
            ${thumb}
          </a>
        </li>`;
      }).join('\n');

  const page = html`
${baseHead('Balla Botond — on technology, collapse, and what comes after', {
  description: SITE_DESC,
  canonical: SITE_URL,
  jsonLd: JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: SITE_NAME,
    description: SITE_DESC,
    url: SITE_URL,
    author: { '@type': 'Person', name: SITE_AUTHOR, url: 'https://ballabotond.com' },
  }),
})}
${siteHeader()}
<main>
  <ul class="post-list">
    ${postCards}
  </ul>
</main>
${siteFooter()}
</body>
</html>`;

  return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// ── Public: Single Post ───────────────────────────────────────────────────────

async function postPage(slug, env, request) {
  let post, prev, next;
  try {
    post = await env.DB.prepare(
      `SELECT * FROM posts WHERE slug = ? AND status = 'published'`
    ).bind(slug).first();
    if (!post) return errorPage(404, 'Post Not Found', 'This post does not exist or has not been published yet.');

    const allPosts = await env.DB.prepare(
      `SELECT id, slug, title FROM posts WHERE status = 'published' ORDER BY created_at ASC`
    ).all();
    const list = allPosts.results || [];
    const idx = list.findIndex(p => p.id === post.id);
    prev = idx > 0 ? list[idx - 1] : null;
    next = idx < list.length - 1 ? list[idx + 1] : null;
  } catch (e) {
    return errorPage(500, 'Database Error', e.message);
  }

  // Deduplicate views via a cookie — only count once per browser per post
  const cookieHeader = request.headers.get('Cookie') || '';
  const viewedCookie = cookieHeader.split(';').map(c => c.trim()).find(c => c.startsWith('viewed='));
  const viewedIds = viewedCookie
    ? viewedCookie.slice('viewed='.length).split(',').filter(Boolean)
    : [];
  const postIdStr = String(post.id);
  const alreadyViewed = viewedIds.includes(postIdStr);

  if (!alreadyViewed) {
    await env.DB.prepare(`UPDATE posts SET views = views + 1 WHERE id = ?`).bind(post.id).run();
    viewedIds.push(postIdStr);
    if (viewedIds.length > 200) viewedIds.splice(0, viewedIds.length - 200);
  }

  const tagSpans = renderTags(post.tags);
  const cover = post.cover_url
    ? `<img class="post-cover" src="${escapeHtml(post.cover_url)}" alt="${escapeHtml(post.title)}">`
    : '';

  const navLinks = (prev || next) ? html`
  <nav class="post-nav">
    <div>${prev ? `<a href="/${escapeHtml(prev.slug)}">&larr; ${escapeHtml(prev.title)}</a>` : ''}</div>
    <div>${next ? `<a href="/${escapeHtml(next.slug)}">${escapeHtml(next.title)} &rarr;</a>` : ''}</div>
  </nav>` : '';

  const views = (post.views || 0) + (alreadyViewed ? 0 : 1);
  const metaParts = [
    formatDate(post.created_at),
    post.read_time ? `${post.read_time} MIN READ` : null,
    `${views.toLocaleString('en-US')} ${views === 1 ? 'VIEW' : 'VIEWS'}`,
  ].filter(Boolean).join(' &middot; ');

  const postDesc = post.subtitle || excerpt(post.body_html);
  const postUrl  = `${SITE_URL}/${post.slug}`;
  const postImg  = post.cover_url
    ? (post.cover_url.startsWith('/') ? SITE_URL + post.cover_url : post.cover_url)
    : '';

  const articleJsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: postDesc,
    url: postUrl,
    datePublished: post.created_at,
    dateModified: post.updated_at,
    author: { '@type': 'Person', name: SITE_AUTHOR, url: 'https://ballabotond.com' },
    publisher: { '@type': 'Person', name: SITE_AUTHOR, url: SITE_URL },
    inLanguage: post.lang === 'hu' ? 'hu-HU' : 'en-US',
    ...(postImg ? { image: postImg } : {}),
    ...(post.tags ? { keywords: post.tags } : {}),
  });

  const page = html`
${baseHead(`${post.title} — ${SITE_NAME}`, {
  description: postDesc,
  canonical: postUrl,
  ogType: 'article',
  ogImage: postImg,
  lang: post.lang || 'en',
  jsonLd: articleJsonLd,
})}
${siteHeader()}
<article>
  <header class="post-header">
    ${tagSpans ? `<div class="post-tags">${tagSpans}</div>` : ''}
    <h1 class="post-title">${escapeHtml(post.title)}</h1>
    ${post.subtitle ? `<p class="post-subtitle">${escapeHtml(post.subtitle)}</p>` : ''}
    <div class="post-meta">${metaParts}</div>
    <hr>
  </header>
  ${cover}
  <div class="post-body">${post.body_html}</div>
</article>
${navLinks}
${siteFooter()}
</body>
</html>`;

  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });
  if (!alreadyViewed) {
    headers.append('Set-Cookie', `viewed=${viewedIds.join(',')}; Path=/; Max-Age=2592000; SameSite=Lax`);
  }
  return new Response(page, { headers });
}

// ── Admin: Upload to R2 ───────────────────────────────────────────────────────

async function handleUpload(request, env) {
  let formData;
  try {
    formData = await request.formData();
  } catch (e) {
    return jsonError(400, 'Could not parse multipart form data.');
  }

  const file = formData.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') {
    return jsonError(400, 'No file provided.');
  }

  const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4'];
  if (!allowed.includes(file.type)) {
    return jsonError(400, 'File type not allowed. Allowed: JPEG, PNG, GIF, WebP, MP4.');
  }

  const MAX_SIZE = 50 * 1024 * 1024;
  const buffer = await file.arrayBuffer();
  if (buffer.byteLength > MAX_SIZE) {
    return jsonError(400, 'File too large. Maximum size is 50MB.');
  }

  const ext = file.name ? file.name.split('.').pop().toLowerCase() : extFromMime(file.type);
  const rand = Math.random().toString(36).slice(2, 6);
  const key = `uploads/${Date.now()}-${rand}.${ext}`;

  try {
    await env.MEDIA_BUCKET.put(key, buffer, { httpMetadata: { contentType: file.type } });
  } catch (e) {
    return jsonError(500, 'R2 upload failed: ' + e.message);
  }

  return new Response(JSON.stringify({ url: `/media/${key}` }), {
    headers: { 'Content-Type': 'application/json' },
  });
}

function extFromMime(mime) {
  const map = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'video/mp4': 'mp4' };
  return map[mime] || 'bin';
}

async function serveMedia(key, env) {
  if (!key) return new Response('Not found', { status: 404 });
  try {
    const object = await env.MEDIA_BUCKET.get(key);
    if (!object) return new Response('Not found', { status: 404 });
    const headers = new Headers();
    headers.set('Content-Type', object.httpMetadata?.contentType || 'application/octet-stream');
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    return new Response(object.body, { headers });
  } catch (e) {
    return new Response('Error fetching media', { status: 500 });
  }
}

// ── SEO: sitemap + robots ─────────────────────────────────────────────────────

async function sitemapXml(env) {
  let posts;
  try {
    const result = await env.DB.prepare(
      `SELECT slug, updated_at FROM posts WHERE status = 'published' ORDER BY created_at DESC`
    ).all();
    posts = result.results || [];
  } catch (e) {
    return new Response('<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>', {
      headers: { 'Content-Type': 'application/xml' },
    });
  }

  const postEntries = posts.map(p => {
    const lastmod = p.updated_at ? p.updated_at.slice(0, 10) : '';
    return `  <url>
    <loc>${SITE_URL}/${escapeXml(p.slug)}</loc>
    ${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>`;
  }).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
${postEntries}
</urlset>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}

function robotsTxt() {
  const body = `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${SITE_URL}/sitemap.xml`;
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' },
  });
}

function escapeXml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function jsonError(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ── Admin: Save Post ──────────────────────────────────────────────────────────

async function handleSave(request, env) {
  let form;
  try {
    form = await request.formData();
  } catch (e) {
    return errorPage(400, 'Bad Request', 'Could not parse form data.');
  }

  const id       = form.get('id') || null;
  const title    = (form.get('title') || '').trim();
  const subtitle = (form.get('subtitle') || '').trim();
  const bodyHtml = form.get('body_html') || '';
  const coverUrl = (form.get('cover_url') || '').trim();
  const tags     = (form.get('tags') || '').trim();
  const lang     = form.get('lang') === 'hu' ? 'hu' : 'en';
  const status   = form.get('status') === 'published' ? 'published' : 'draft';
  const readTime = calcReadTime(bodyHtml);

  if (!title) return errorPage(400, 'Validation Error', 'Title is required.');

  try {
    if (id) {
      const existing = await env.DB.prepare(`SELECT slug FROM posts WHERE id = ?`).bind(id).first();
      if (!existing) return errorPage(404, 'Not Found', 'Post not found.');
      let slug = existing.slug;
      const baseSlug = slugify(title);
      if (slugify(existing.slug) !== baseSlug) {
        slug = await uniqueSlug(baseSlug, env, id);
      }
      await env.DB.prepare(`
        UPDATE posts SET
          title = ?, subtitle = ?, body_html = ?, cover_url = ?, tags = ?,
          lang = ?, status = ?, read_time = ?, slug = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(title, subtitle || null, bodyHtml, coverUrl || null, tags || null,
               lang, status, readTime, slug, id).run();
    } else {
      const baseSlug = slugify(title);
      const slug = await uniqueSlug(baseSlug, env);
      await env.DB.prepare(`
        INSERT INTO posts (title, subtitle, body_html, cover_url, tags, lang, status, read_time, slug)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(title, subtitle || null, bodyHtml, coverUrl || null, tags || null,
               lang, status, readTime, slug).run();
    }
  } catch (e) {
    return errorPage(500, 'Database Error', e.message);
  }

  return Response.redirect(new URL(request.url).origin + '/admin', 302);
}

// ── Admin: Delete Post ────────────────────────────────────────────────────────

async function handleDelete(id, env) {
  try {
    await env.DB.prepare(`DELETE FROM posts WHERE id = ?`).bind(id).run();
  } catch (e) {
    return errorPage(500, 'Database Error', e.message);
  }
  return new Response(null, { status: 302, headers: { Location: '/admin' } });
}

async function uniqueSlug(base, env, excludeId = null) {
  let slug = base;
  let i = 2;
  while (true) {
    const existing = await env.DB.prepare(
      'SELECT id FROM posts WHERE slug = ?'
    ).bind(slug).first();
    if (!existing || (excludeId && existing.id === parseInt(excludeId))) break;
    slug = base + '-' + i++;
  }
  return slug;
}

// ── Admin: Editor ─────────────────────────────────────────────────────────────

async function editorPage(id, env) {
  let post = null;
  if (id) {
    try {
      post = await env.DB.prepare(`SELECT * FROM posts WHERE id = ?`).bind(id).first();
      if (!post) return errorPage(404, 'Post Not Found', 'This post does not exist.');
    } catch (e) {
      return errorPage(500, 'Database Error', e.message);
    }
  }

  const isEdit = !!post;
  const pageTitle = isEdit ? `Edit: ${post.title}` : 'New Post';

  const deleteBtn = isEdit ? html`
    <form id="delete-form" method="POST" action="/admin/delete/${post.id}" style="margin-left:auto;">
      <button type="submit" class="btn btn-danger">Delete Post</button>
    </form>` : '';

  const coverPreviewStyle = (post && post.cover_url) ? '' : 'display:none;';
  const coverPreviewSrc   = (post && post.cover_url) ? escapeHtml(post.cover_url) : '';

  const trixExtra = html`
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/trix@1.3.1/dist/trix.css">
  <script src="https://cdn.jsdelivr.net/npm/trix@1.3.1/dist/trix.js"></script>`;

  const page = html`
${baseHead(pageTitle + ' — Admin', { extra: trixExtra })}
<div class="admin-layout">
  ${adminHeader()}
  <div class="editor-layout">
    <div class="editor-panel">
      <form method="POST" action="/admin/save" id="post-form">
        ${isEdit ? `<input type="hidden" name="id" value="${post.id}">` : ''}
        <input type="hidden" name="cover_url" id="cover_url" value="${isEdit && post.cover_url ? escapeHtml(post.cover_url) : ''}">
        <input type="text" name="title" id="title" class="input-title" placeholder="Post title"
          value="${isEdit ? escapeHtml(post.title) : ''}" autocomplete="off" required>
        <input type="text" name="subtitle" id="subtitle" class="input-subtitle" placeholder="Subtitle (optional)"
          value="${isEdit && post.subtitle ? escapeHtml(post.subtitle) : ''}" autocomplete="off">
        <div class="fields-row">
          <div class="field-group">
            <label class="field-label" for="tags">Tags (comma-separated)</label>
            <input type="text" name="tags" id="tags" class="input-tags" placeholder="AGI, Technology, Philosophy"
              value="${isEdit && post.tags ? escapeHtml(post.tags) : ''}" autocomplete="off">
          </div>
          <div class="field-group">
            <label class="field-label" for="lang">Language</label>
            <select name="lang" id="lang">
              <option value="en" ${(!isEdit || post.lang === 'en') ? 'selected' : ''}>English</option>
              <option value="hu" ${(isEdit && post.lang === 'hu') ? 'selected' : ''}>Hungarian</option>
            </select>
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">Cover image</label>
          <div class="cover-upload-area" onclick="document.getElementById('cover-file').click()">
            <input type="file" id="cover-file" accept="image/jpeg,image/png,image/gif,image/webp" style="display:none;">
            <span class="cover-upload-label" id="cover-label">${isEdit && post.cover_url ? 'Change cover image' : 'Click to upload cover image'}</span>
            <img id="cover-preview" class="cover-preview" src="${coverPreviewSrc}" alt="" style="${coverPreviewStyle}">
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">Content</label>
          <input id="post-body" type="hidden" name="body_html" value="${isEdit ? escapeHtml(post.body_html || '') : ''}">
          <trix-editor input="post-body" placeholder="Begin writing…"></trix-editor>
        </div>
        <div class="editor-actions">
          <button type="submit" name="status" value="draft" class="btn">Save Draft</button>
          <button type="submit" name="status" value="published" class="btn btn-rust">Publish</button>
          ${deleteBtn}
        </div>
      </form>
    </div>
    <div class="preview-panel">
      <div class="preview-label">Live Preview</div>
      <div class="post-tags" id="preview-tags" style="margin-bottom:12px;"></div>
      <div class="preview-title" id="preview-title">${isEdit ? escapeHtml(post.title) : 'Untitled'}</div>
      <div class="preview-subtitle" id="preview-subtitle" ${!isEdit || !post.subtitle ? 'style="display:none"' : ''}>${isEdit && post.subtitle ? escapeHtml(post.subtitle) : ''}</div>
      <div class="preview-body" id="preview-body">${isEdit ? post.body_html : ''}</div>
    </div>
  </div>
</div>
<script src="/static/editor.js"></script>
<script>
  window.addEventListener('trix-initialize', function() {
    ${isEdit && post.body_html ? `document.querySelector('trix-editor').editor.loadHTML(${JSON.stringify(post.body_html)});` : ''}
  });
</script>
</body>
</html>`;

  return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// ── Admin: Dashboard ──────────────────────────────────────────────────────────

async function adminDashboard(env) {
  let posts;
  try {
    const result = await env.DB.prepare(
      `SELECT id, slug, title, status, read_time, views, updated_at FROM posts ORDER BY updated_at DESC`
    ).all();
    posts = result.results || [];
  } catch (e) {
    return errorPage(500, 'Database Error', e.message);
  }

  const rows = posts.length === 0
    ? `<tr><td colspan="5" style="text-align:center;padding:32px;font-family:'Cormorant Garamond',serif;font-style:italic;color:var(--ink-light);">No posts yet. <a href="/admin/new" style="color:var(--rust);">Create your first post.</a></td></tr>`
    : posts.map(p => html`
      <tr>
        <td><div class="post-table-title">${escapeHtml(p.title)}</div><div class="table-meta" style="margin-top:4px;">${escapeHtml(p.slug)}</div></td>
        <td><span class="status-badge status-${escapeHtml(p.status)}">${escapeHtml(p.status)}</span></td>
        <td class="table-meta">${formatDate(p.updated_at)}</td>
        <td class="table-meta">${p.read_time ? p.read_time + ' min' : '—'}</td>
        <td class="table-meta">${p.views ? Number(p.views).toLocaleString('en-US') : '0'}</td>
        <td>
          <div class="table-actions">
            <a href="/admin/edit/${p.id}" class="btn" style="font-size:9px;padding:6px 12px;">Edit</a>
            <form method="POST" action="/admin/delete/${p.id}" style="display:inline;" onsubmit="return confirm('Delete this post?')">
              <button type="submit" class="btn btn-danger" style="font-size:9px;padding:6px 12px;">Delete</button>
            </form>
          </div>
        </td>
      </tr>`).join('\n');

  const page = html`
${baseHead('Admin — Balla Botond', {})}
<div class="admin-layout">
  ${adminHeader()}
  <div class="admin-content">
    <div class="admin-toolbar">
      <h1 class="admin-title">Posts</h1>
      <a href="/admin/new" class="btn btn-rust">+ New Post</a>
    </div>
    <table class="posts-table">
      <thead>
        <tr>
          <th>Title</th>
          <th>Status</th>
          <th>Updated</th>
          <th>Read time</th>
          <th>Views</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
</div>
</body>
</html>`;

  return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// ── Admin Header ──────────────────────────────────────────────────────────────

function adminHeader() {
  return html`
  <header class="admin-header">
    <div class="admin-header-left">
      <span class="admin-site-name">Balla Botond</span>
      <span class="admin-badge">Admin</span>
    </div>
    <nav class="admin-nav">
      <a href="/admin">Posts</a>
      <a href="/admin/new">New Post</a>
      <a href="/" target="_blank">View Blog</a>
      <a href="/admin/logout">Logout</a>
    </nav>
  </header>`;
}

// ── Error Page ────────────────────────────────────────────────────────────────

function errorPage(status, title, detail) {
  const page = html`
${baseHead(title + ' — Balla Botond', {})}
${siteHeader()}
<div style="max-width:640px;margin:96px auto;padding:0 64px;text-align:center;">
  <div style="font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.2em;text-transform:uppercase;color:var(--rust);margin-bottom:16px;">Error ${status}</div>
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

// ── Embedded static file contents ─────────────────────────────────────────────
// These are loaded at deploy time. Keep in sync with public/style.css and public/editor.js.

const CSS_CONTENT = `@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,700;0,900;1,400;1,700;1,900&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,600;1,300;1,400;1,600&family=JetBrains+Mono:wght@300;400&display=swap');

:root {
  --cream:        #F5F0E8;
  --cream-dark:   #EDE8DC;
  --ink:          #1A1714;
  --ink-muted:    #4A4540;
  --ink-light:    #8A8078;
  --rust:         #8B3A2A;
  --rust-light:   #C4614A;
  --gold:         #B89A5A;
  --border:       #D4CCBC;
  --surface:      #EFEBE2;
}

* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  background: var(--cream);
  color: var(--ink);
  font-size: 18px;
  line-height: 1.75;
}

a { color: inherit; text-decoration: none; }

/* ── SITE HEADER ── */
.site-header {
  position: sticky;
  top: 0;
  z-index: 100;
  background: var(--cream);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 32px 64px;
}

.site-name {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--ink);
}

.site-tagline {
  font-family: 'Cormorant Garamond', serif;
  font-style: italic;
  font-size: 14px;
  color: var(--ink-light);
}

/* ── POST LIST ── */
.post-list {
  list-style: none;
}

.post-card {
  border-bottom: 1px solid var(--border);
  transition: background 0.15s ease;
}

.post-card:hover {
  background: var(--cream-dark);
}

.post-card a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 48px;
  padding: 48px 64px;
}

.post-card-content {
  flex: 1;
  min-width: 0;
}

.post-tags {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--rust);
  margin-bottom: 12px;
}

.post-tags span + span::before {
  content: ' · ';
  color: var(--ink-light);
}

.post-title {
  font-family: 'Playfair Display', serif;
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
  margin-bottom: 10px;
  color: var(--ink);
}

.post-subtitle {
  font-family: 'Cormorant Garamond', serif;
  font-style: italic;
  font-weight: 300;
  font-size: 18px;
  color: var(--ink-muted);
  margin-bottom: 16px;
}

.post-meta {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--ink-light);
}

.post-thumbnail {
  flex-shrink: 0;
  width: 200px;
  height: 140px;
  object-fit: cover;
  display: block;
}

/* ── EMPTY STATE ── */
.empty-state {
  text-align: center;
  padding: 96px 64px;
  font-family: 'Cormorant Garamond', serif;
  font-style: italic;
  font-size: 22px;
  color: var(--ink-light);
}

/* ── SITE FOOTER ── */
.site-footer {
  border-top: 1px solid var(--border);
  padding: 32px 64px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--ink-light);
}

.site-footer a:hover {
  color: var(--ink);
}

/* ── SINGLE POST PAGE ── */
.post-header {
  max-width: 780px;
  margin: 0 auto;
  padding: 64px 64px 48px;
}

.post-header .post-title {
  font-size: clamp(36px, 5vw, 64px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: -0.02em;
  margin-bottom: 16px;
}

.post-header .post-subtitle {
  font-size: 22px;
  margin-bottom: 24px;
}

.post-header .post-meta {
  margin-bottom: 32px;
}

.post-header hr {
  border: none;
  border-top: 1px solid var(--border);
  margin: 32px 0 0;
}

.post-cover {
  width: 100%;
  max-height: 480px;
  object-fit: cover;
  display: block;
}

.post-body {
  max-width: 680px;
  margin: 0 auto;
  padding: 48px 64px 96px;
}

.post-body h2 {
  font-family: 'Playfair Display', serif;
  font-size: 26px;
  font-weight: 700;
  margin: 48px 0 20px;
  color: var(--ink);
}

.post-body h3 {
  font-family: 'Playfair Display', serif;
  font-size: 20px;
  font-style: italic;
  margin: 36px 0 16px;
  color: var(--ink);
}

.post-body p {
  font-family: 'Cormorant Garamond', serif;
  font-size: 19px;
  font-weight: 300;
  line-height: 1.8;
  margin-bottom: 24px;
  color: var(--ink-muted);
}

.post-body blockquote {
  border-left: 3px solid var(--rust-light);
  padding-left: 24px;
  margin: 36px 0;
  font-style: italic;
  font-size: 22px;
  color: var(--rust);
  font-weight: 300;
  font-family: 'Cormorant Garamond', serif;
}

.post-body img {
  max-width: 100%;
  margin: 36px 0;
  display: block;
}

.post-body figure {
  margin: 36px 0;
}

.post-body figcaption {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--ink-light);
  margin-top: 10px;
  text-align: center;
  text-transform: uppercase;
}

.post-body a {
  color: var(--rust);
  border-bottom: 1px solid var(--rust-light);
}

.post-body ul,
.post-body ol {
  padding-left: 24px;
  margin-bottom: 24px;
  font-family: 'Cormorant Garamond', serif;
  font-size: 19px;
  font-weight: 300;
  line-height: 1.8;
  color: var(--ink-muted);
}

.post-body pre {
  background: var(--surface);
  border: 1px solid var(--border);
  padding: 24px;
  overflow-x: auto;
  margin: 36px 0;
  font-family: 'JetBrains Mono', monospace;
  font-size: 14px;
  line-height: 1.6;
}

.post-body code {
  font-family: 'JetBrains Mono', monospace;
  font-size: 15px;
  background: var(--surface);
  padding: 2px 6px;
  border-radius: 2px;
}

.post-body pre code {
  background: none;
  padding: 0;
  font-size: 14px;
}

/* ── POST NAVIGATION ── */
.post-nav {
  border-top: 1px solid var(--border);
  padding: 32px 64px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 24px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--rust);
}

.post-nav a:hover {
  color: var(--rust-light);
}

/* ── ADMIN ── */
.admin-layout {
  background: var(--cream-dark);
  min-height: 100vh;
}

.admin-header {
  background: var(--cream);
  border-bottom: 1px solid var(--border);
  padding: 20px 40px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.admin-header-left {
  display: flex;
  align-items: center;
  gap: 24px;
}

.admin-site-name {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--ink);
}

.admin-badge {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--rust);
  background: var(--surface);
  border: 1px solid var(--border);
  padding: 3px 8px;
}

.admin-nav {
  display: flex;
  gap: 16px;
  align-items: center;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
}

.admin-nav a {
  color: var(--ink-muted);
  transition: color 0.15s;
}

.admin-nav a:hover { color: var(--rust); }

.admin-content {
  max-width: 1100px;
  margin: 0 auto;
  padding: 40px;
}

/* Admin dashboard table */
.admin-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 32px;
}

.admin-title {
  font-family: 'Playfair Display', serif;
  font-size: 24px;
  font-weight: 700;
  color: var(--ink);
}

.btn {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  padding: 10px 20px;
  border: 1px solid var(--border);
  background: var(--cream);
  color: var(--ink);
  cursor: pointer;
  transition: all 0.15s;
  display: inline-block;
}

.btn:hover {
  background: var(--ink);
  color: var(--cream);
  border-color: var(--ink);
}

.btn-rust {
  background: var(--rust);
  color: var(--cream);
  border-color: var(--rust);
}

.btn-rust:hover {
  background: var(--rust-light);
  border-color: var(--rust-light);
}

.btn-danger {
  background: transparent;
  color: var(--rust);
  border-color: var(--rust);
}

.btn-danger:hover {
  background: var(--rust);
  color: var(--cream);
}

.posts-table {
  width: 100%;
  border-collapse: collapse;
  background: var(--cream);
  border: 1px solid var(--border);
}

.posts-table th {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--ink-light);
  padding: 12px 16px;
  text-align: left;
  border-bottom: 1px solid var(--border);
  font-weight: 400;
}

.posts-table td {
  padding: 16px;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}

.posts-table tr:last-child td {
  border-bottom: none;
}

.posts-table tr:hover td {
  background: var(--surface);
}

.post-table-title {
  font-family: 'Playfair Display', serif;
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.status-badge {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  padding: 3px 8px;
  border-radius: 2px;
}

.status-draft {
  background: var(--surface);
  color: var(--ink-light);
  border: 1px solid var(--border);
}

.status-published {
  background: var(--rust);
  color: var(--cream);
}

.table-meta {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: var(--ink-light);
  letter-spacing: 0.1em;
}

.table-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

/* Admin editor */
.editor-layout {
  display: grid;
  grid-template-columns: 60% 40%;
  min-height: calc(100vh - 65px);
}

.editor-panel {
  padding: 40px;
  border-right: 1px solid var(--border);
  background: var(--cream-dark);
  overflow-y: auto;
}

.preview-panel {
  padding: 40px;
  background: var(--cream);
  overflow-y: auto;
  position: sticky;
  top: 65px;
  height: calc(100vh - 65px);
}

.preview-label {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--ink-light);
  margin-bottom: 24px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
}

.field-group {
  margin-bottom: 24px;
}

.field-label {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--ink-light);
  display: block;
  margin-bottom: 8px;
}

input[type="text"],
input[type="password"],
select,
textarea {
  width: 100%;
  background: var(--cream);
  border: 1px solid var(--border);
  color: var(--ink);
  padding: 10px 14px;
  font-size: 15px;
  outline: none;
  transition: border-color 0.15s;
}

input[type="text"]:focus,
input[type="password"]:focus,
select:focus,
textarea:focus {
  border-color: var(--ink-muted);
}

.input-title {
  font-family: 'Playfair Display', serif;
  font-size: 28px;
  font-weight: 700;
  border: none;
  background: transparent;
  width: 100%;
  color: var(--ink);
  padding: 0;
  margin-bottom: 16px;
  outline: none;
  line-height: 1.2;
}

.input-title::placeholder {
  color: var(--border);
}

.input-subtitle {
  font-family: 'Cormorant Garamond', serif;
  font-style: italic;
  font-size: 18px;
  border: none;
  background: transparent;
  width: 100%;
  color: var(--ink-muted);
  padding: 0;
  margin-bottom: 24px;
  outline: none;
  border-bottom: 1px solid var(--border);
  padding-bottom: 16px;
}

.input-subtitle::placeholder {
  color: var(--border);
}

.input-tags {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
}

.fields-row {
  display: flex;
  gap: 16px;
  margin-bottom: 24px;
}

.fields-row .field-group {
  flex: 1;
  margin-bottom: 0;
}

/* Cover upload */
.cover-upload-area {
  border: 1px dashed var(--border);
  padding: 20px;
  text-align: center;
  background: var(--cream);
  cursor: pointer;
  transition: border-color 0.15s;
  position: relative;
}

.cover-upload-area:hover {
  border-color: var(--ink-muted);
}

.cover-upload-label {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--ink-light);
  cursor: pointer;
}

.cover-preview {
  max-width: 100%;
  max-height: 120px;
  object-fit: cover;
  display: block;
  margin: 12px auto 0;
}

/* Trix customization */
trix-editor {
  background: var(--cream);
  border: 1px solid var(--border);
  min-height: 480px;
  padding: 20px;
  font-family: 'Cormorant Garamond', serif;
  font-size: 18px;
  font-weight: 300;
  line-height: 1.8;
  color: var(--ink-muted);
  outline: none;
}

trix-toolbar {
  background: var(--surface);
  border: 1px solid var(--border);
  border-bottom: none;
  padding: 8px;
}

trix-toolbar .trix-button-group {
  border: 1px solid var(--border);
  margin-right: 4px;
}

trix-toolbar .trix-button {
  background-color: transparent;
  border: none;
  color: var(--ink-muted);
  font-size: 13px;
  padding: 4px 8px;
  cursor: pointer;
}

trix-toolbar .trix-button:hover,
trix-toolbar .trix-button.trix-active {
  background-color: var(--cream-dark);
  color: var(--ink);
}

/* Editor actions */
.editor-actions {
  margin-top: 24px;
  display: flex;
  gap: 12px;
  align-items: center;
  padding-top: 24px;
  border-top: 1px solid var(--border);
}

.editor-actions .btn-rust {
  padding: 12px 28px;
}

/* Login page */
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--cream-dark);
}

.login-box {
  background: var(--cream);
  border: 1px solid var(--border);
  padding: 48px;
  width: 100%;
  max-width: 400px;
}

.login-title {
  font-family: 'Playfair Display', serif;
  font-size: 22px;
  font-weight: 700;
  margin-bottom: 8px;
  color: var(--ink);
}

.login-subtitle {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--ink-light);
  margin-bottom: 32px;
}

.login-error {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--rust);
  background: rgba(139, 58, 42, 0.08);
  border: 1px solid rgba(139, 58, 42, 0.2);
  padding: 10px 14px;
  margin-bottom: 20px;
  text-transform: uppercase;
}

/* Preview styles */
.preview-title {
  font-family: 'Playfair Display', serif;
  font-size: 28px;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: -0.02em;
  color: var(--ink);
  margin-bottom: 12px;
}

.preview-subtitle {
  font-family: 'Cormorant Garamond', serif;
  font-style: italic;
  font-weight: 300;
  font-size: 18px;
  color: var(--ink-muted);
  margin-bottom: 16px;
}

.preview-body {
  font-family: 'Cormorant Garamond', serif;
  font-size: 17px;
  font-weight: 300;
  line-height: 1.8;
  color: var(--ink-muted);
}

.preview-body h2 {
  font-family: 'Playfair Display', serif;
  font-size: 22px;
  font-weight: 700;
  margin: 32px 0 14px;
  color: var(--ink);
}

.preview-body h3 {
  font-family: 'Playfair Display', serif;
  font-size: 17px;
  font-style: italic;
  margin: 24px 0 10px;
  color: var(--ink);
}

.preview-body p { margin-bottom: 18px; }

.preview-body blockquote {
  border-left: 3px solid var(--rust-light);
  padding-left: 16px;
  margin: 24px 0;
  font-style: italic;
  color: var(--rust);
  font-size: 18px;
}

.preview-body img { max-width: 100%; margin: 20px 0; display: block; }
.preview-body ul, .preview-body ol { padding-left: 20px; margin-bottom: 18px; }
.preview-body a { color: var(--rust); border-bottom: 1px solid var(--rust-light); }

/* ── RESPONSIVE ── */
@media (max-width: 768px) {
  .site-header {
    padding: 24px 24px;
    flex-direction: column;
    gap: 8px;
    text-align: center;
    position: relative;
  }

  .post-card a {
    padding: 32px 24px;
    gap: 0;
  }

  .post-thumbnail {
    display: none;
  }

  .post-title {
    font-size: 22px;
  }

  .site-footer {
    padding: 24px 24px;
    flex-direction: column;
    gap: 8px;
    text-align: center;
  }

  .post-header {
    padding: 40px 24px 32px;
  }

  .post-header .post-title {
    font-size: clamp(28px, 8vw, 48px);
  }

  .post-body {
    padding: 32px 24px 64px;
  }

  .post-nav {
    padding: 24px 24px;
    flex-direction: column;
    gap: 16px;
    text-align: center;
  }

  .editor-layout {
    grid-template-columns: 1fr;
  }

  .editor-panel {
    border-right: none;
    border-bottom: 1px solid var(--border);
    padding: 24px;
  }

  .preview-panel {
    position: static;
    height: auto;
    padding: 24px;
  }

  .admin-content {
    padding: 24px;
  }

  .admin-header {
    padding: 16px 24px;
    flex-wrap: wrap;
    gap: 12px;
  }

  .posts-table {
    font-size: 13px;
  }

  .posts-table th:nth-child(3),
  .posts-table td:nth-child(3),
  .posts-table th:nth-child(4),
  .posts-table td:nth-child(4) {
    display: none;
  }

  .fields-row {
    flex-direction: column;
  }

  .login-box {
    margin: 24px;
    padding: 32px 24px;
  }
}`;

const EDITOR_JS_CONTENT = `/* Admin editor — R2 upload, live preview, form handling */

(function () {
  'use strict';

  const titleInput    = document.getElementById('title');
  const subtitleInput = document.getElementById('subtitle');
  const tagsInput     = document.getElementById('tags');
  const trixEditor    = document.querySelector('trix-editor');

  const previewTitle    = document.getElementById('preview-title');
  const previewSubtitle = document.getElementById('preview-subtitle');
  const previewTags     = document.getElementById('preview-tags');
  const previewBody     = document.getElementById('preview-body');

  let previewTimer = null;

  function updatePreview() {
    if (previewTitle && titleInput) {
      previewTitle.textContent = titleInput.value || 'Untitled';
    }
    if (previewSubtitle && subtitleInput) {
      previewSubtitle.textContent = subtitleInput.value;
      previewSubtitle.style.display = subtitleInput.value ? '' : 'none';
    }
    if (previewTags && tagsInput) {
      const tags = tagsInput.value.split(',').map(t => t.trim()).filter(Boolean);
      previewTags.innerHTML = tags.map(t => '<span>' + escapeHtml(t) + '</span>').join('');
    }
    if (previewBody && trixEditor) {
      previewBody.innerHTML = trixEditor.innerHTML;
    }
  }

  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(updatePreview, 300);
  }

  if (titleInput)    titleInput.addEventListener('input', schedulePreview);
  if (subtitleInput) subtitleInput.addEventListener('input', schedulePreview);
  if (tagsInput)     tagsInput.addEventListener('input', schedulePreview);
  if (trixEditor)    trixEditor.addEventListener('trix-change', schedulePreview);

  updatePreview();

  const coverInput    = document.getElementById('cover-file');
  const coverUrlField = document.getElementById('cover_url');
  const coverPreview  = document.getElementById('cover-preview');
  const coverLabel    = document.getElementById('cover-label');

  if (coverInput) {
    coverInput.addEventListener('change', async function () {
      const file = this.files[0];
      if (!file) return;
      coverLabel.textContent = 'Uploading…';
      try {
        const url = await uploadFile(file);
        coverUrlField.value = url;
        coverPreview.src = url;
        coverPreview.style.display = 'block';
        coverLabel.textContent = 'Change cover image';
      } catch (e) {
        coverLabel.textContent = 'Upload failed — try again';
        console.error(e);
      }
    });
  }

  document.addEventListener('trix-initialize', function () {
    const toolbar = document.querySelector('trix-toolbar');
    if (!toolbar) return;

    const fileTools = toolbar.querySelector('.trix-button-group--file-tools');
    if (fileTools) {
      const imgBtn = document.createElement('button');
      imgBtn.type = 'button';
      imgBtn.className = 'trix-button trix-button--icon';
      imgBtn.setAttribute('title', 'Insert image');
      imgBtn.setAttribute('data-trix-action', 'x-insert-image');
      imgBtn.innerHTML = '&#128247;';
      fileTools.appendChild(imgBtn);
    }

    toolbar.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-trix-action="x-insert-image"]');
      if (!btn) return;
      e.preventDefault();
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = 'image/jpeg,image/png,image/gif,image/webp';
      picker.addEventListener('change', async function () {
        const file = this.files[0];
        if (!file) return;
        btn.textContent = '…';
        try {
          const url = await uploadFile(file);
          const editor = document.querySelector('trix-editor').editor;
          const attachment = new Trix.Attachment({ url, contentType: file.type });
          editor.insertAttachment(attachment);
        } catch (err) {
          alert('Image upload failed: ' + err.message);
        } finally {
          btn.innerHTML = '&#128247;';
        }
      });
      picker.click();
    });
  });

  async function uploadFile(file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/admin/upload', { method: 'POST', body: formData });
    if (!res.ok) throw new Error('Upload HTTP ' + res.status);
    const data = await res.json();
    if (!data.url) throw new Error('No URL in response');
    return data.url;
  }

  const deleteForm = document.getElementById('delete-form');
  if (deleteForm) {
    deleteForm.addEventListener('submit', function (e) {
      if (!confirm('Delete this post? This cannot be undone.')) {
        e.preventDefault();
      }
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

})();`;

// ── Favicon SVG ───────────────────────────────────────────────────────────────
const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <!-- Dark background -->
  <rect width="32" height="32" rx="5" fill="#1A1714"/>
  <!-- Outer eye shape (two arcs forming a lens) -->
  <path d="M 4 16 Q 16 4 28 16 Q 16 28 4 16 Z" fill="none" stroke="#B89A5A" stroke-width="1.5"/>
  <!-- Iris ring -->
  <circle cx="16" cy="16" r="5" fill="none" stroke="#B89A5A" stroke-width="1.5"/>
  <!-- Pupil -->
  <circle cx="16" cy="16" r="2" fill="#8B3A2A"/>
  <!-- Subtle highlight -->
  <circle cx="18" cy="14" r="0.75" fill="#B89A5A" opacity="0.6"/>
</svg>`;
