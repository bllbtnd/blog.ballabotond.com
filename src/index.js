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

  // SEO
  if (method === 'GET' && path === '/sitemap.xml') return sitemapXml(env);
  if (method === 'GET' && path === '/robots.txt')  return robotsTxt();

  // Public routes
  if (method === 'GET' && path === '/') return homePage(env);
  if (method === 'GET' && path.startsWith('/')) {
    const slug = path.slice(1);
    if (!slug.startsWith('admin') && !slug.startsWith('media')) return postPage(slug, env);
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

async function postPage(slug, env) {
  let post, prev, next;
  try {
    post = await env.DB.prepare(
      `SELECT * FROM posts WHERE slug = ? AND status = 'published'`
    ).bind(slug).first();
    if (!post) return errorPage(404, 'Post Not Found', 'This post does not exist or has not been published yet.');

    await env.DB.prepare(`UPDATE posts SET views = views + 1 WHERE id = ?`).bind(post.id).run();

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

  const tagSpans = renderTags(post.tags);
  const cover = post.cover_url
    ? `<img class="post-cover" src="${escapeHtml(post.cover_url)}" alt="${escapeHtml(post.title)}">`
    : '';

  const navLinks = (prev || next) ? html`
  <nav class="post-nav">
    <div>${prev ? `<a href="/${escapeHtml(prev.slug)}">&larr; ${escapeHtml(prev.title)}</a>` : ''}</div>
    <div>${next ? `<a href="/${escapeHtml(next.slug)}">${escapeHtml(next.title)} &rarr;</a>` : ''}</div>
  </nav>` : '';

  const metaParts = [
    formatDate(post.created_at),
    post.read_time ? `${post.read_time} MIN READ` : null,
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

  return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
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
