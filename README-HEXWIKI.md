# HexWiki × Quartz

Quartz v5.5.0 预览项目，内容来自本地 Hexo `source/_posts/collections`。

## 预览

```bash
export PATH=/home/wanger/tools/node/bin:$PATH
cd /home/wanger/codes/hexo-wiki-quartz
NODE_OPTIONS=--max-old-space-size=6144 npx quartz build
node scripts/localize-assets.mjs
python3 -m http.server 8090 --bind 0.0.0.0 --directory public
```

访问 <http://192.168.10.17:8090/>。

`npm run build:local` 等价于构建 + `scripts/localize-assets.mjs`。

## 说明

- `quartz.config.yaml`：站点标题、中文 locale、插件（explorer / graph / backlinks / search / latex / recent-notes）。
- `content/`：从 Hexo collections 导入的 Markdown；`content/index.md` 是首页。
- `scripts/localize-assets.mjs`：把 d3 / PixiJS / KaTeX 放到 `public/static/vendor`，重写 CDN URL，并恢复 `public/images` 符号链接；构建后必须运行。
- `parseTags: false` 避免把代码里的 `#include`、`#0x...` 当成 Obsidian 标签。
- `public/images` 指向 `/home/wanger/codes/hexo-wiki/source/images`，不复制 1.8GB 图片。
