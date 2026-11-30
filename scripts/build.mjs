import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { marked } from 'marked';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(ROOT, 'content');
const TEMPLATES = path.join(ROOT, 'templates');
const ASSETS = path.join(ROOT, 'src', 'assets');
const OUT = path.join(ROOT, 'site');
const SITE_URL = (process.env.SITE_URL || 'https://yueyao.github.io/blog-archive/').replace(/\/$/, '') + '/';
const PAGE_SIZE = 24;
const TYPE_LABEL = { posts: '博文', notes: '调研' };
const HTML_LABEL = '页面';
const HTML_DIR = path.join(CONTENT, 'html');

const tpl = Object.fromEntries(
  ['layout', 'list', 'detail', 'item'].map((name) => [
    name,
    fs.readFileSync(path.join(TEMPLATES, `${name}.html`), 'utf8'),
  ]),
);

function fill(template, vars) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => (vars[key] ?? '').toString());
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugify(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
}

function normalizeDate(value) {
  if (!value) return '';
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }
  return String(value).slice(0, 10);
}

function plainText(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collect() {
  const docs = [];
  for (const type of Object.keys(TYPE_LABEL)) {
    const dir = path.join(CONTENT, type);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.md'))) {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const { data, content } = matter(raw);
      if (data.draft === true) continue;
      if (!data.title) throw new Error(`${type}/${file} 缺少 title 字段`);
      if (!data.date) throw new Error(`${type}/${file} 缺少 date 字段`);
      const slug = data.slug || path.basename(file, '.md');
      let body = marked.parse(content);
      const toc = [];
      const usedIds = new Set();
      body = body.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (_, level, inner) => {
        const text = inner.replace(/<[^>]+>/g, '').trim();
        let id = slugify(text) || `section-${toc.length + 1}`;
        if (usedIds.has(id)) id = `${id}-${toc.length + 1}`;
        usedIds.add(id);
        toc.push({ level: Number(level), text, id });
        return `<h${level} id="${id}">${inner}</h${level}>`;
      });
      docs.push({
        type,
        typeLabel: TYPE_LABEL[type],
        slug,
        title: data.title,
        date: normalizeDate(data.date),
        updated: data.updated ? normalizeDate(data.updated) : '',
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        summary: data.summary || plainText(content).slice(0, 120),
        body,
        toc,
        url: `${type}/${slug}/`,
        absoluteUrl: `${SITE_URL}${type}/${slug}/`,
        text: plainText(content).slice(0, 2000),
      });
    }
  }
  return docs.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function parseHtmlMeta(raw) {
  const match = raw.match(/^\s*<!--\s*([\s\S]*?)-->/);
  if (!match) return { data: {}, content: raw };
  const inner = match[1].trim();
  if (!inner.startsWith('---')) return { data: {}, content: raw };
  const close = inner.indexOf('\n---', 3);
  if (close === -1) return { data: {}, content: raw };
  try {
    const parsed = matter(`---\n${inner.slice(4, close)}\n---\n`);
    return { data: parsed.data, content: raw.slice(match[0].length) };
  } catch {
    return { data: {}, content: raw };
  }
}

function metaContent(html, keys) {
  const wanted = keys.map((key) => key.toLowerCase());
  const re = /<meta\b[^>]*>/gi;
  let match;
  while ((match = re.exec(html))) {
    const tag = match[0];
    const name = tag.match(/\b(?:name|property)\s*=\s*["']([^"']+)["']/i);
    if (!name || !wanted.includes(name[1].toLowerCase())) continue;
    const content = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
    if (content) return content[1].trim();
  }
  return '';
}

function htmlText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function collectHtml() {
  const docs = [];
  if (!fs.existsSync(HTML_DIR)) return docs;
  const today = new Date().toISOString().slice(0, 10);

  function walk(dir, parts) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, [...parts, entry.name]);
        continue;
      }
      if (!entry.name.toLowerCase().endsWith('.html')) continue;

      const raw = fs.readFileSync(full, 'utf8');
      const { data, content } = parseHtmlMeta(raw);
      if (data.draft === true) continue;

      const rel = [...parts, entry.name].join('/');
      const titleMatch = content.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = data.title
        || metaContent(content, ['og:title'])
        || (titleMatch ? titleMatch[1].trim() : '')
        || path.basename(entry.name, '.html');
      const published = metaContent(content, ['date', 'article:published_time']).slice(0, 10);
      const fileDate = entry.name.match(/^(\d{4}-\d{2}-\d{2})/);
      const date = normalizeDate(data.date) || published || (fileDate ? fileDate[1] : '') || today;
      const keywordMeta = metaContent(content, ['keywords']);
      const tags = Array.isArray(data.tags)
        ? data.tags.map(String)
        : keywordMeta.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean);
      const text = htmlText(content);
      const summary = data.summary || metaContent(content, ['description', 'og:description']) || text.slice(0, 120);

      const rootPrefix = '../'.repeat(parts.length + 1);
      const backLink = data.inject_nav === false ? '' : `<style>.archive-return{position:fixed;left:16px;bottom:16px;z-index:2147483647;padding:6px 12px;background:#fff;color:#2f6f5e;border:1px solid #d8e4de;border-radius:999px;font:13px/1.4 system-ui,sans-serif;text-decoration:none}</style><a class="archive-return" href="${rootPrefix}index.html">← 返回归档</a>`;
      let output = content;
      if (backLink) {
        output = output.includes('</body>')
          ? output.replace('</body>', `${backLink}\n</body>`)
          : `${output}\n${backLink}`;
      }

      docs.push({
        type: 'html',
        typeLabel: HTML_LABEL,
        slug: rel,
        title,
        date,
        updated: data.updated ? normalizeDate(data.updated) : '',
        tags,
        summary,
        toc: [],
        url: `html/${rel}`,
        absoluteUrl: `${SITE_URL}html/${rel}`,
        text: text.slice(0, 2000),
        output,
      });
    }
  }

  walk(HTML_DIR, []);
  return docs;
}

// 复制 HTML 页面旁的非 HTML 资源（zip、图片、数据文件等），
// 保持相对目录结构，避免页面里的下载链接 / 资源引用在发布后 404。
function copyHtmlAssets() {
  if (!fs.existsSync(HTML_DIR)) return 0;
  let count = 0;
  function walk(dir, parts) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, [...parts, entry.name]);
        continue;
      }
      if (entry.name.toLowerCase().endsWith('.html')) continue;
      const rel = [...parts, entry.name].join('/');
      const target = path.join(OUT, 'html', rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(full, target);
      count += 1;
    }
  }
  walk(HTML_DIR, []);
  return count;
}

function writePage(relPath, html) {
  const target = path.join(OUT, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, html, 'utf8');
}

// 基于静态资源内容生成版本号，样式/脚本变更时 URL 随之变化，
// 强制浏览器与 CDN 拉取新版本，避免缓存导致旧样式残留。
function assetVersion() {
  const hash = crypto.createHash('sha256');
  for (const name of ['style.css', 'app.js']) {
    hash.update(fs.readFileSync(path.join(ASSETS, name)));
  }
  return hash.digest('hex').slice(0, 10);
}
const ASSET_VERSION = assetVersion();

function layout(vars) {
  return fill(tpl.layout, {
    TITLE: vars.title,
    DESCRIPTION: vars.description || '',
    ASSETS: vars.assets,
    ROOT: vars.assets === 'assets/' ? './' : '../../',
    BODY: vars.body,
    VERSION: ASSET_VERSION,
    YEAR: new Date().getFullYear(),
  });
}

function renderItem(doc, rootPrefix) {
  return fill(tpl.item, {
    KEY: doc.url,
    URL: `${rootPrefix}${doc.url}`,
    DATE: formatDate(doc.date),
    TYPE: doc.typeLabel,
    TITLE: escapeHtml(doc.title),
    SUMMARY: escapeHtml(doc.summary),
    TAGS_ATTR: escapeHtml(doc.tags.join('|')),
    TAGS_TEXT: doc.tags.length ? `#${doc.tags.map(escapeHtml).join('  #')}` : doc.typeLabel,
  });
}

function renderList(docs, page, totalPages, rootPrefix, assets, heading = '全部归档', allTags = [], isHome = false) {
  const items = docs.map((doc) => renderItem(doc, rootPrefix)).join('\n');
  const total = (totalPages - 1) * PAGE_SIZE + docs.length;
  const prev = page > 1 ? `<a class="pager-link" href="${page === 2 ? '' : `page/${page - 1}/`}">← 上一页</a>` : '<span></span>';
  const next = page < totalPages ? `<a class="pager-link" href="page/${page + 1}/">下一页 →</a>` : '<span></span>';
  const tagChips = allTags.length
    ? `<button type="button" class="chip active" data-tag="">全部</button>`
      + allTags.map((tag) => `<button type="button" class="chip" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`).join('')
    : '';
  const hero = isHome
    ? `<section class="hero">
    <p class="hero-eyebrow">Knowledge archive · 持续整理中</p>
    <h1>把读过的、想过的，<br>留在这里。</h1>
    <p>博文、调研与技术笔记的结构化归档。支持全文检索、主题筛选与 RSS 订阅。</p>
    <div class="hero-meta"><span><strong>${total}</strong> 篇内容</span><span><strong>${allTags.length}</strong> 个主题标签</span></div>
  </section>`
    : `<section class="page-head">
    <p class="page-eyebrow">归档</p>
    <h1>${heading}</h1>
    <p>${total} 篇内容</p>
  </section>`;
  const body = fill(tpl.list, {
    HERO: hero,
    TAG_CHIPS: tagChips,
    HINT: isHome ? '按时间倒序排列 · 点击标签筛选' : '按时间倒序排列',
    HEADING: heading,
    TOTAL: String(total),
    ITEMS: items,
    PAGER: totalPages > 1 ? `<nav class="pager">${prev}<span>${page} / ${totalPages}</span>${next}</nav>` : '',
  });
  return layout({
    title: heading === '全部归档'
      ? (page === 1 ? '归档首页 · 全部内容' : `归档首页 · 第 ${page} 页`)
      : `${heading.replace(/<[^>]+>/g, '')} · 归档`,
    description: '博文与调研文档归档，支持标签筛选与全文检索。',
    assets,
    body,
  });
}

function renderDetail(doc, prevDoc, nextDoc, rootPrefix, assets) {
  const tags = doc.tags
    .map((tag) => `<a class="tag" href="${rootPrefix}tags/${encodeURIComponent(tag)}/">#${escapeHtml(tag)}</a>`)
    .join('');
  const toc = doc.toc.length
    ? `<nav class="toc"><p class="toc-title">本页目录</p><ol>${doc.toc
        .map((h) => `<li class="toc-${h.level}"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`)
        .join('')}</ol></nav>`
    : '';
  const nav = [
    prevDoc ? `<a href="${rootPrefix}${prevDoc.url}">← ${escapeHtml(prevDoc.title)}</a>` : '<span></span>',
    nextDoc ? `<a href="${rootPrefix}${nextDoc.url}">${escapeHtml(nextDoc.title)} →</a>` : '<span></span>',
  ].join('');
  const body = fill(tpl.detail, {
    BACK: `${rootPrefix}`,
    TYPE: doc.typeLabel,
    DATE: formatDate(doc.date),
    UPDATED: doc.updated ? ` · 更新于 ${formatDate(doc.updated)}` : '',
    TITLE: escapeHtml(doc.title),
    TAGS: tags,
    TOC: toc,
    CONTENT: doc.body,
    NAV: `<nav class="post-nav">${nav}</nav>`,
  });
  return layout({
    title: `${doc.title} · ${doc.typeLabel}`,
    description: doc.summary,
    assets,
    body,
  });
}

function build() {
  const markdownDocs = collect();
  const htmlDocs = collectHtml();
  const docs = [...markdownDocs, ...htmlDocs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.cpSync(ASSETS, path.join(OUT, 'assets'), { recursive: true });

  htmlDocs.forEach((doc) => writePage(doc.url, doc.output));
  const assetCount = copyHtmlAssets();

  const tags = new Map();
  docs.forEach((doc) => doc.tags.forEach((tag) => tags.set(tag, [...(tags.get(tag) || []), doc])));
  const allTags = [...tags.keys()].sort((a, b) => (tags.get(b).length - tags.get(a).length) || a.localeCompare(b, 'zh-CN'));

  const totalPages = Math.max(1, Math.ceil(docs.length / PAGE_SIZE));
  for (let page = 1; page <= totalPages; page += 1) {
    const slice = docs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const isFirst = page === 1;
    const rootPrefix = isFirst ? '' : '../../';
    const assets = isFirst ? 'assets/' : '../../assets/';
    writePage(
      isFirst ? 'index.html' : `page/${page}/index.html`,
      renderList(slice, page, totalPages, rootPrefix, assets, '全部归档', allTags, isFirst),
    );
  }

  markdownDocs.forEach((doc) => {
    const index = docs.findIndex((item) => item.url === doc.url);
    const bodyHtml = renderDetail(doc, docs[index + 1], docs[index - 1], '../../', '../../assets/');
    writePage(`${doc.url}index.html`, bodyHtml);
  });

  for (const [tag, tagged] of tags) {
    writePage(`tags/${encodeURIComponent(tag)}/index.html`, renderList(
      tagged,
      1,
      1,
      '../../',
      '../../assets/',
      `标签：${escapeHtml(tag)}`,
      allTags,
      false,
    ));
  }

  const index = docs.map((doc) => ({
    title: doc.title,
    summary: doc.summary,
    tags: doc.tags,
    date: doc.date,
    type: doc.typeLabel,
    url: doc.url,
    text: doc.text,
  }));
  writePage('search-index.json', JSON.stringify(index));

  const rssItems = docs
    .slice(0, 50)
    .map((doc) => `    <item>\n      <title>${escapeHtml(doc.title)}</title>\n      <link>${doc.absoluteUrl}</link>\n      <guid>${doc.absoluteUrl}</guid>\n      <pubDate>${new Date(`${doc.date}T00:00:00+08:00`).toUTCString()}</pubDate>\n      <description>${escapeHtml(doc.summary)}</description>\n    </item>`)
    .join('\n');
  writePage('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n    <title>归档 · 博文与调研</title>\n    <link>${SITE_URL}</link>\n    <description>博文与调研文档归档</description>\n${rssItems}\n  </channel>\n</rss>\n`);

  const urls = [SITE_URL, ...docs.map((doc) => doc.absoluteUrl)];
  writePage('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${url}</loc></url>`).join('\n')}\n</urlset>\n`);

  console.log(`构建完成：${markdownDocs.length} 篇 Markdown、${htmlDocs.length} 个 HTML 页面、${assetCount} 个附带资源、${tags.size} 个标签、${totalPages} 个列表页，输出目录 site/`);
}

build();
