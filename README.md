# blog-archive

博文、调研文档与现成 HTML 产物的静态归档站。Markdown 内容在构建时生成独立页面，现成 HTML 文件可原样发布，两者共用同一套列表、标签、搜索与订阅体系，通过 GitHub Actions 自动发布到 GitHub Pages。

站点地址：https://yueyao.github.io/blog-archive/

## 架构

```
content/posts/*.md    正式博文
content/notes/*.md    调研文档
        │  gray-matter + marked → 渲染正文、提取 H2/H3 目录
        │
content/html/*.html   现成 HTML 产物（含子目录）
        │  原样复制，自动提取元数据并注入返回链接
        ▼
scripts/build.mjs
        │
        ▼
site/                  构建产物（不提交，由 Actions 生成并发布）
├── index.html         首页：倒序列表 + 搜索 + 类型过滤
├── page/<n>/          分页列表
├── posts/<slug>/      每篇博文独立页面
├── notes/<slug>/      每篇调研文档独立页面
├── html/<文件名>      现成 HTML 页面，URL 与文件路径一致
├── tags/<tag>/        标签聚合页
├── search-index.json  前端全文检索数据
├── feed.xml           RSS 订阅
├── sitemap.xml
└── assets/            样式与搜索脚本
```

## 内容源格式

在 `content/posts/` 或 `content/notes/` 新增一个 `.md` 文件即可。最小示例：

```markdown
---
title: 文章标题
date: 2026-11-30
tags: [标签一, 标签二]
summary: 摘要文字
slug: my-post
draft: false
---

## 正文小标题

正文使用标准 Markdown 书写。
```

`title` 与 `date` 必填；`summary` 缺省时从正文截取；`slug` 缺省时取文件名；`draft: true` 的文章不会生成页面。

### 直接放入现成 HTML

把 HTML 文件放进 `content/html/`（支持子目录）即可，**无需改写**。构建时原样复制到 `site/html/<原路径>`，例如 `content/html/reports/q1.html` → `html/reports/q1.html`，URL 与文件路径保持一致。

HTML 旁边的附带资源（zip、图片、PDF、数据文件等）会被一并复制到站点对应路径。例如 `content/html/agent-harness/index.html` 中引用 `harness-source.zip`，只要两个文件放在同一目录，发布后下载链接即可正常使用。

元数据按以下优先级自动提取，全部可省略：

| 字段 | 来源顺序 |
| --- | --- |
| 标题 | 顶部注释 frontmatter → `<meta property="og:title">` → `<title>` → 文件名 |
| 日期 | frontmatter → `<meta name="date">` / `article:published_time` → 文件名前 10 位 `YYYY-MM-DD` → 构建当天 |
| 标签 | frontmatter → `<meta name="keywords">`（逗号分隔） |
| 摘要 | frontmatter → `<meta name="description">` → 正文纯文本前 120 字 |

需要精细控制时，在 HTML 文件最开头加一段注释 frontmatter：

```html
<!--
---
title: 自定义标题
date: 2026-11-30
tags: [报告, 前端]
summary: 摘要文字
inject_nav: false
draft: false
---
-->
<!doctype html>
<html>...</html>
```

`inject_nav: false` 关闭左下角自动注入的「返回归档」按钮；`draft: true` 跳过该文件。若 HTML 内含 `<base>` 标签，注入链接的相对路径会以它为基准，此时应关闭注入或自行放置导航。

## 本地命令

```bash
npm install       # 首次安装依赖
npm run build     # 生成 site/
npm run dev       # 构建并启动本地预览 http://localhost:4173
```

## 部署链路

推送到 `main` → `.github/workflows/deploy.yml` → `npm ci` → `npm run build` → 上传 `site/` 产物 → `deploy-pages` 发布。无需手动操作。

若需更换站点域名或路径，修改 `scripts/build.mjs` 顶部的 `SITE_URL` 默认值，或设置同名环境变量。

## 设计决策

| 决策 | 理由 |
| --- | --- |
| 双内容通道 | Markdown 走模板渲染，现成 HTML 走原样复制；兼顾写作效率与外部产物的零改动接入 |
| HTML 页面保留原文件路径 | URL 与 `content/html/` 下的路径一致，便于把已有目录结构直接搬入仓库 |
| 全相对路径 | 项目站点部署在 `/blog-archive/` 子路径下，相对路径避免 `base` 配置错误导致资源 404 |
| 搜索用前端索引而非后端 | Pages 不提供服务端运行时；索引为静态 JSON，按需加载，零成本 |
| 目录式 URL `<slug>/index.html` | Markdown 页面无需 `.html` 后缀，URL 更干净；HTML 产物则保留原文件名 |
| 构建产物不入库 | 仓库保持内容源单一事实来源，避免生成文件与源文件不一致 |

## 后续扩展

1. **规模增长**：文章超过 200 篇时，搜索索引应拆分为按年份分片，避免单次加载过大。
2. **图片资源**：HTML 页面的图片可与 HTML 放在同一目录，构建时自动复制；大图使用外部图床或对象存储，避免触碰 1 GB 站点上限。
3. **阅读体验**：可接入阅读时长估算、文章内锚点高亮、代码高亮（highlight.js 本地化引入）。
4. **访问质量**：面向国内读者时绑定自定义域名并接入 CDN；`github.io` 直连稳定性存在波动。
5. **内容回溯**：需要版本化展示时，可用 `$schema` 字段扩展 frontmatter，构建脚本按 schema 渲染不同模板。
