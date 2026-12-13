# HexWiki 知识库

基于 [Quartz v5.5.0](https://quartz.jzhao.xyz/) 构建的个人知识库站点，用来整理阅读笔记、技术文档和长期积累的资料。

站点保留 Obsidian 风格的知识组织方式：

- 文件系统目录树浏览
- 全文搜索
- 关系图谱与反向链接
- 文件夹页 / 标签页
- KaTeX 数学公式
- 响应式阅读布局
- 左右侧栏宽度可拖拽调整

## 技术栈

- Quartz `5.5.0`
- Node.js `>= 22.22`
- TypeScript / Preact / esbuild
- KaTeX
- Pagefind

## 目录结构

```text
.
├── quartz.config.yaml          # 站点标题、语言、插件配置
├── content/
│   └── index.md                # 首页模板
├── quartz/
│   ├── styles/custom.scss      # HexWiki 主题样式
│   ├── static/sidebar-resize.js # 左右侧栏拖拽
│   └── components/             # Quartz 组件
├── scripts/
│   ├── build.mjs               # 构建入口，可用 HEXWIKI_BASE_URL 覆盖域名
│   └── localize-assets.mjs     # 本地化 d3 / PixiJS / KaTeX 资源
├── package.json
└── public/                     # 构建产物，不提交
```

## 本地开发

安装依赖：

```bash
npm install
```

构建并本地化静态资源：

```bash
# 默认 baseUrl 为 localhost:8090
npm run build:local

# 部署时指定站点域名
HEXWIKI_BASE_URL=wiki.example.com npm run build:local
```

启动预览：

```bash
python3 -m http.server 8090 --bind 0.0.0.0 --directory public
```

也可以只启动 Quartz 开发服务器：

```bash
npx quartz build --serve
```

## 数据说明

仓库只保留站点代码和首页模板，不提交知识库正文数据。

`content/collections/` 是外部 Markdown 数据，已在 `.gitignore` 中排除；`public/` 和 `node_modules/` 同样不提交。

图片是可选的外部资源。构建时通过环境变量指定：

```bash
HEXWIKI_IMAGES_DIR=/path/to/images npm run build:local
```

也可以把图片树放在 `static/images/`。`scripts/localize-assets.mjs` 会在 `public/images` 创建链接；没有图片时会跳过，不影响构建。

## 配置说明

- `parseTags: false`：避免把代码中的 `#include`、`#0x...` 误识别为标签。
- 图谱和 KaTeX 使用本地资源，不依赖 CDN。
- 左右侧栏宽度保存在浏览器 `localStorage`，双击拖拽条可恢复默认值。

## 许可

站点代码基于 Quartz，遵循其 MIT License。知识库正文内容不在本仓库中。
