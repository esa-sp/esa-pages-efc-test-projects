# Docusaurus 静态回归用例

从官方 `create-docusaurus@3.10.2` 的 JavaScript classic 模板生成，保留经典预设和默认主题样式，并缩减为一个首页和一个嵌套文档。上游采用 MIT 许可证。 [官方模板](https://github.com/facebook/docusaurus/tree/v3.10.2/packages/create-docusaurus/templates) · [生成文档](https://docusaurus.io/docs/installation)

控制台项目名为 `efc-docusaurus`，根目录为 `public-projects/docusaurus`。使用 Node 24.x、`npm ci --no-audit --no-fund` 和 `npm run build`。静态产物目录为 `build`，未命中的路径返回 Docusaurus 生成的 404 页面。

从仓库根目录运行本地验收：

```sh
node scripts/run-public-local.mjs docusaurus
```

探针覆盖首页、嵌套文档、自定义 404 状态和正文，以及两个页面实际引用的同域 JavaScript/CSS。
