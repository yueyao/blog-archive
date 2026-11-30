---
title: 如何新增一篇博文或调研文档
date: 2026-11-30
updated: 2026-11-30
tags:
  - 使用说明
  - 工程
summary: 只需在 content 目录增加一个 Markdown 文件，构建脚本会自动生成独立页面、更新索引、标签、搜索数据、RSS 与站点地图。
slug: how-to-write
draft: false
---

## 两种内容类型

- `content/posts/`：正式博文，面向公开发布。
- `content/notes/`：调研文档、摘录与技术笔记。

两类文件使用同一套字段，生成后分别落在 `posts/<slug>/index.html` 与 `notes/<slug>/index.html`。

## Frontmatter 字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `title` | 是 | 页面标题 |
| `date` | 是 | 发布日期，格式 `YYYY-MM-DD` |
| `updated` | 否 | 更新日期 |
| `tags` | 否 | 标签数组 |
| `summary` | 否 | 摘要，缺省时从正文自动截取 |
| `slug` | 否 | URL 标识，缺省时使用文件名 |
| `draft` | 否 | 设为 `true` 时不生成页面 |

## 完整示例

```markdown
---
title: 我的第一篇文章
date: 2026-11-30
tags: [随笔, 前端]
summary: 这是一段摘要。
slug: my-first-post
draft: false
---

## 小标题

正文使用标准 Markdown 书写。
```

推送到 `main` 分支后，GitHub Actions 会自动重新构建并发布。本地预览可执行 `npm run dev`。
