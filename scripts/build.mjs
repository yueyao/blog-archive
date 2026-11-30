import fs from 'node:fs';
import path from 'node:path';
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
        date: String(data.date).slice(0, 10),
        updated: data.updated ? String(data.updated).slice(0, 10) : '',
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

function writePage(relPath, html) {
  const target = path.join(OUT, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, html, 'utf8');
}

function layout(vars) {
  return fill(tpl.layout, {
    TITLE: vars.title,
    DESCRIPTION: vars.description || '',
    ASSETS: vars.assets,
    ROOT: vars.assets === 'assets/' ? './' : '../../',
    BODY: vars.body,
    YEAR: new Date().getFullYear(),
  });
}

function renderItem(doc, rootPrefix) {
  const tags = doc.tags
    .map((tag) => `<a class="tag" href="${rootPrefix}tags/${encodeURIComponent(tag)}/">#${escapeHtml(tag)}</a>`)
    .join('');
  return fill(tpl.item, {
    KEY: doc.url,
    URL: `${rootPrefix}${doc.url}`,
    DATE: formatDate(doc.date),
    TYPE: doc.typeLabel,
    TITLE: escapeHtml(doc.title),
    SUMMARY: escapeHtml(doc.summary),
    TAGS: tags,
  });
}

function renderList(docs, page, totalPages, rootPrefix, assets, heading = '全部归档') {
  const items = docs.map((doc) => renderItem(doc, rootPrefix)).join('\n');
  const prev = page > 1 ? `<a class="pager-link" href="${page === 2 ? '' : `page/${page - 1}/`}">← 上一页</a>` : '<span></span>';
  const next = page < totalPages ? `<a class="pager-link" href="page/${page + 1}/">下一页 →</a>` : '<span></span>';
  const body = fill(tpl.list, {
    HEADING: heading,
    TOTAL: String((totalPages - 1) * PAGE_SIZE + docs.length),
    ITEMS: items,
    PAGER: totalPages > 1 ? `<nav class="pager">${prev}<span>${page} / ${totalPages}</span>${next}</nav>` : '',
  });
  return layout({
    title: heading === '全部归档'
      ? (page === 1 ? '归档首页 · 博文与调研' : `归档首页 · 第 ${page} 页`)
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
  const docs = collect();
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.cpSync(ASSETS, path.join(OUT, 'assets'), { recursive: true });

  const totalPages = Math.max(1, Math.ceil(docs.length / PAGE_SIZE));
  for (let page = 1; page <= totalPages; page += 1) {
    const slice = docs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const isFirst = page === 1;
    const rootPrefix = isFirst ? '' : '../../';
    const assets = isFirst ? 'assets/' : '../../assets/';
    writePage(isFirst ? 'index.html' : `page/${page}/index.html`, renderList(slice, page, totalPages, rootPrefix, assets));
  }

  docs.forEach((doc, index) => {
    const bodyHtml = renderDetail(doc, docs[index + 1], docs[index - 1], '../../', '../../assets/');
    writePage(`${doc.url}index.html`, bodyHtml);
  });

  const tags = new Map();
  docs.forEach((doc) => doc.tags.forEach((tag) => tags.set(tag, [...(tags.get(tag) || []), doc])));
  for (const [tag, tagged] of tags) {
    writePage(`tags/${encodeURIComponent(tag)}/index.html`, renderList(
      tagged,
      1,
      1,
      '../../',
      '../../assets/',
      `标签：${escapeHtml(tag)}`,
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

  console.log(`构建完成：${docs.length} 篇文档，${tags.size} 个标签，${totalPages} 个列表页，输出目录 site/`);
}

build();
