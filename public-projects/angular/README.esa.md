# Angular 静态预渲染

以 [Angular CLI 21.2.31](https://www.npmjs.com/package/@angular/cli/v/21.2.31) 官方 `ng new` 生成的应用为基础，保留上游 MIT 许可证。用例将 [Angular 的输出模式](https://angular.dev/guide/prerendering)设为 `static`，只部署嵌套的浏览器产物 `dist/angular/browser`。首页和指南页在构建时分别生成 HTML。

控制台根目录为 `public-projects/angular`。使用 Node.js 24.x、`npm ci --no-audit --no-fund` 和 `npm run build`。静态资源目录为 `dist/angular/browser`，EdgeFunction 入口留空。未知路由由 ESA 使用独立的 `404.html` 返回。

从测试仓库根目录运行本地验收。

```bash
node scripts/run-public-local.mjs angular
```

探针检查首页、`/guide/getting-started/` 的预渲染内容、自定义 404 和首页实际引用的同源 JavaScript 与 CSS 资源。
