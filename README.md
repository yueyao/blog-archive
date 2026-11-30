# blog-archive

博文与调研文档的静态归档站。内容源为 Markdown，构建时批量生成**每篇一个独立 HTML 页面**，通过 GitHub Actions 自动发布到 GitHub Pages。

站点地址：https://yueyao.github.io/blog-archive/

## 架构

```
content/posts/*.md   正式博文
content/notes/*.md   调研文档
        │
        ├── gray-matter 解析 frontmatter
        ├── marked 渲染正文 + 提取 H2/H3 生成目录
        ▼
scripts/build.mjs
        │
        ▼
site/                  构建产物（不提交，由 Actions 生成并发布）
├── index.html         首页：倒序列表 + 搜索 + 类型过滤
├── page/<n>/          分页列表
├── posts/<slug>/      每篇博文独立页面
├── notes/<slug>/      每篇调研文档独立页面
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
| 数据驱动生成独立 HTML | 新增内容只需写 Markdown；页面 URL 稳定、可直接分享，同时保留静态托管的零运维优势 |
| 全相对路径 | 项目站点部署在 `/blog-archive/` 子路径下，相对路径避免 `base` 配置错误导致资源 404 |
| 搜索用前端索引而非后端 | Pages 不提供服务端运行时；索引为静态 JSON，按需加载，零成本 |
| 目录式 URL `<slug>/index.html` | 无需 `.html` 后缀，URL 更干净，且兼容静态服务器的目录索引行为 |
| 构建产物不入库 | 仓库保持内容源单一事实来源，避免生成文件与源文件不一致 |

## 后续扩展

1. **规模增长**：文章超过 200 篇时，搜索索引应拆分为按年份分片，避免单次加载过大。
2. **图片资源**：建议放在 `src/assets/images/`，由构建脚本复制；大图使用外部图床或对象存储，避免触碰 1 GB 站点上限。
3. **阅读体验**：可接入阅读时长估算、文章内锚点高亮、代码高亮（highlight.js 本地化引入）。
4. **访问质量**：面向国内读者时绑定自定义域名并接入 CDN；`github.io` 直连稳定性存在波动。
5. **内容回溯**：需要版本化展示时，可用 `$schema` 字段扩展 frontmatter，构建脚本按 schema 渲染不同模板。
