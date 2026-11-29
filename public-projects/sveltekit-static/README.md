# SvelteKit 静态站点

基于 Svelte 官方 `sv@0.17.1` 的最小模板和静态适配器生成，保留 MIT 许可声明。使用 SvelteKit 2，采用 `svelte.config.js` 声明官方静态适配器，覆盖 ESA 框架检测识别的静态配置。 [官方脚手架](https://github.com/sveltejs/cli/tree/sv%400.17.1) · [静态适配器文档](https://svelte.dev/docs/kit/adapter-static)

ESA 控制台根目录填写 `public-projects/sveltekit-static`，框架为 SvelteKit，Node 选 `24.x`。用 `npm ci --no-audit --no-fund` 安装依赖，`npm run build` 生成 `build` 目录。根布局启用预渲染，`/guide/setup/` 有独立的 `index.html`，不存在的路径返回自定义 404。

从测试仓库根目录运行以下命令安装、构建并验收。

```sh
node scripts/run-public-local.mjs sveltekit-static
```

固定断言覆盖首页、嵌套预渲染路由、静态 `robots.txt` 和自定义 404。公共探针还请求当次页面引用的同源构建资源。

```sh
node scripts/probe-public.mjs public-projects/sveltekit-static <部署地址>
```
