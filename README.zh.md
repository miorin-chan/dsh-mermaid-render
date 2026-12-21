# dsh-mermaid-render

[English](README.md) | 中文

面向 DeepSeek Harness（DSH）的轻量 Mermaid 渲染服务（`ctx.dshMermaidRender`）与可选共享图表视图壳，
底层基于零运行时依赖的 [obsidianmd/pele](https://github.com/obsidianmd/pele)，
并在同一个多插件行 bundle 内附带可独立开关的场景子插件。

## 包含的插件行

安装本 bundle 后，DSH「插件」页会展示四行可独立启停的组件：

- **Mermaid 渲染服务**（`@miorin/dsh-mermaid-render`）：提供按需懒加载的 `ctx.dshMermaidRender` 客户端服务（`render`、
  `mount`、`detectType`、`supports`、`exportSvg`、`exportPng`）与可选的 `DiagramCard` 视图壳。
  不含 Mermaid 的会话不加载 `client.pele.js`。
- **会话 Mermaid 渲染**（`@miorin/dsh-mermaid-render/chat`）：轻薄会话子插件，
  接入 `conversation.chat.markdown.fence`（`mermaid` / `mmd`），自动覆盖主对话助手回复、展开的推理过程、
  工具详情、右侧边栏子代理/侧边对话、消息翻译卡片及只读归档会话。
- **Mermaid 文件预览**（`@miorin/dsh-mermaid-render/file`）：轻薄文档预览子插件，
  接入右侧边栏 `ctx.documentPreviews` 与 `sidebar.right.tab.document`，直接渲染独立的 `.mmd` 与 `.mermaid` 文件，
  同时保留原生查看器菜单切换纯文本与文件刷新联动。
- **Markdown 预览 Mermaid 渲染**（`@miorin/dsh-mermaid-render/markdown`，
  默认关闭）：可选的右侧边栏 `.md`/`.markdown` 并列查看器（`Markdown (Mermaid)`），
  复用原生 `MarkdownText` 并将其中的 `mermaid`/`mmd` 代码块渲染为交互式图表，顶部查看器菜单可随时切回原生 `Markdown`。
  已知边界：YAML Frontmatter 以原文代码块展示、按完整字节加载而非分页读取。

## 主要特性

- **零启动开销与零外部依赖**：Pele 引擎（覆盖 Mermaid 12.1.0 全部 33 种内置图种）独立打入包内按需分块 `client.pele.js`，
  首次遇到定型 Mermaid 图表且接近视口时再加载。
- **原生主题零重绘联动**：将 DSH `--dsw-alias-*` 映射到 `--pele-*` CSS 变量，深浅色及自定义皮肤实时切换无需重绘。
- **流式零闪烁与温和回退**：流式生成期间保持原生高亮代码块；语法错误自动回退源码块并在底栏提供可折叠的纯文本报错详情。
- **顺手的查看与导出**：支持图表/源码切换、拖拽平移与缩放（`⌘`/`Ctrl`+滚轮、双指捏合、
  双击；普通滚轮保留给对话滚动）、全屏灯箱、复制源码以及保留当前主题配色的 PNG / SVG 导出。
- **默认零外发安全边界**：默认关闭外链与外图（`links: false`、`images: false`）、忽略脚本回调并限制源码/输出/边数上限。

## 兼容要求与源码构建

要求 DeepSeek Harness `>=0.3.0-rc.4 <0.3.1-0`。

本地源码准备与检查：

```sh
pnpm install
npm run check
```

随后通过 DSH 插件管理器安装该目录即可。

## 相关文档

- [产品设计](DESIGN.md)
- [文档索引](docs/README.md)
- [实现说明](docs/IMPLEMENTATION.md)
- [第三方许可声明](THIRD-PARTY-NOTICES.md)
