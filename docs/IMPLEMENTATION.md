# 实现说明

产品目标与验收标准见[产品设计](../DESIGN.md)。

## 单包多插件行机制

当前 DSH 的 `dsh-app-boot` 对包内子路径行（如 `@miorin/dsh-mermaid-render/chat`）原生支持
独立的 `locale/*.json` 与 `icon` 导出，而 `dsh-client-modules` 仅挂载包根条目对应的 `client.js`（跳过子路径行）。
据此，本 bundle 采用「Host 子路径激活行 + Client 根包服务与按需场景装配」架构：

- **Host 根行（`src/host/index.ts` → `index.js`）**：
  通过 `ctx.provide('dshMermaidRenderHost', registry)` 提供带引用计数的场景注册表，
  并通过 `ctx.connection.fetch.register` 注册认证只读路由 `GET /api/dsh-mermaid-render.scenes`，
  返回当前活跃的场景 ID 列表（`Cache-Control: no-store`），不占用常驻 SSE 连接。
- **Host 子路径行（`src/lib/chat.ts`、`src/lib/file.ts`、`src/lib/markdown.ts` → `lib/*.js`）**：
  仅声明 `inject = ['dshMermaidRenderHost']`，
  在 `ctx.effect` 中分别调用 `activate('chat')` / `activate('file')` / `activate('markdown')`；
  其中 `dsh-mermaid-render-markdown` 在 `cordis.patch.yml` 中声明 `disabled: true` 默认关闭，由用户在插件页按需开启。
  关闭任意子行时 Cordis 自动释放激活；关闭根行时所有子行自动挂起，同时浏览器模块表卸载整个 Client 模块。
- **Client 根包（`src/client/index.tsx` → `client.js`）**：
  - 通过 `ctx.provide('dshMermaidRender', service)` 向同页任意插件公开渲染服务与可选的 `DiagramCard` 视图壳；
  - 启动时以及收到 `ctx.remote.$on('plugin-manager/changed')` 或 `ctx.on('connection/reset')` 时拉取
    `GET /api/dsh-mermaid-render.scenes`，按差量挂载/卸载各场景模块的插槽注册，实现零重启热开关。

## 引擎与按需懒加载

- `src/client/pele-chunk.ts` 由定制 `scripts/build.mts`（已在工作区 `tools/dsh-plugin-ts/policy.json`
  的 `exemptSync` 中登记）单独打包压缩为同目录的 `client.pele.js`（DSH 包内 chunk 协议：
  `window.__ModuleLoader__.load({ id, chunk: 'client.pele.js', factory })`）。
- `client.js` 仅在首次实际渲染定型且进入视口附近的 Mermaid 代码块时调用 `require.async('./client.pele.js')`，
  对不含 Mermaid 的会话无额外下载与解析开销。
- 每次调用 `render()` / `mount()` 均强制锁定 `links: false`、`images: false` 以及源码长度、SVG 长度和最大边数上限。
- `exportSvg()` 与 `exportPng()` 在导出前读取当前元素的 `getComputedStyle` 并递归展开 `--pele-*` 变量，
  将其内联进根 `<svg style="...">`，同时在 PNG 栅格化时以解析后的 `--pele-bg` 铺底，确保深色主题导出后仍清晰可读。

## 会话场景接入（`src/client/scenes/chat.tsx`）

向 `conversation.chat.markdown.fence`（`hoc` 插槽）注册 `mermaid` 与 `mmd` 两个语言键，直接把 `code`、`meta`、
`streaming` 与宿主传入的原生代码卡片 `children` 交给 `ctx.dshMermaidRender.DiagramCard`。
卡片根节点及全屏灯箱内容均标记 `data-archive-safe=""`，以兼容只读归档会话浏览。

## 右侧边栏文档预览接入（`src/client/scenes/document.tsx`、`file.tsx`、`markdown.tsx`）

两类文档预览共用 `document.tsx` 中的 `decodeUtf8Bytes` 与 `mountDocumentViewer`，
通过 `ctx.inject(['documentPreviews'], ...)` 可选接入 `dsh-client-ui-sidebar-documentpreview`，
文档预览包只提供编译期类型。
查看器异步读取 `Blob` 并严格解码 UTF-8，分别提示读取失败与编码错误。
刷新时只显示与当前 `Blob` 对应的结果，组件卸载或切换文件后丢弃旧读取结果。

- **独立文件预览（`file.tsx`）**：注册 `id: '@miorin/dsh-mermaid-render/file'`、`extensions: ['mmd', 'mermaid']`、
  `loading: 'bytes-complete'`、`wrap: false`（`extension` 默认优先级高于 `builtin`，
  顶部原生查看器菜单自动保留「纯文本」切换与文件刷新）；空文件与非法 UTF-8 返回温和提示，
  有效内容交给 `DiagramCard`（`variant="document"`，按 `resourceAddress` 设 `key`），
  外层 `.dsh-mmd-doc` 重置 `TextPreview` 继承的 `white-space: pre` 与等宽字体。
- **可选 Markdown 预览（`markdown.tsx`）**：注册并列查看器 `id: '@miorin/dsh-mermaid-render/markdown'`、
  `extensions: ['md', 'markdown']`、`title: () => 'Markdown (Mermaid)'`、`loading: 'bytes-complete'`、`wrap: false`。
  由于 `sidebar.right.tab.document` 为 `keyed` 插槽而非 `hoc`，
  通过复用 `@deepseek-ai/dsh-client-ui-primitives` 公开导出的 `MarkdownDelegateProvider`、`MarkdownText`、
  `FenceCodeBlock` 与 `FenceMathBlock` 实现：将 `mermaid`/`mmd` 围栏交给 `DiagramCard`（`variant="inline"`，
  回退到原生 `FenceCodeBlock`），`math` 交给 `FenceMathBlock`，其余代码交给 `FenceCodeBlock`。
  顶部原生下拉菜单可随时切回内置 `Markdown` 或纯文本。
  已知边界：YAML Frontmatter 以 `<pre>` 原文展示、采用完整字节读入以避免分页 `streaming` 阻塞首屏图表、
  相对图片路径按宿主 `api/file?path=...` 约定解析。

## 升级验证点

DSH 升级后重点复核：

1. `dsh-app-boot` 子路径元数据解析（`./chat`、
   `./file` 与 `./markdown` 各自的 `locale/*.json` 与 `icon`）在插件页展示正常，且 `./markdown` 默认处于关闭状态；
2. `dsh-client-modules` 包内分块路由（`/plugins/@miorin/dsh-mermaid-render/client.pele.js`）与
   `require.async` 正常加载；
3. `conversation.chat.markdown.fence`、`ctx.documentPreviews` 与 `sidebar.right.tab.document` 签名、
   `ctx.connection.fetch.register`、`plugin-manager/changed` 转发事件、宿主 `api/file` 图
   片路由约定以及 `@deepseek-ai/dsh-client-ui-primitives` 导出的 `MarkdownText` / `MarkdownDelegateProvider`
   / `FenceCodeBlock` / `FenceMathBlock` / `Modal` / `Menu` / `Tooltip` / 图标与 `--dsw-alias-*` 主题变量保持兼容。
