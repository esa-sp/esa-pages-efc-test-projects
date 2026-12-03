# ESA Nuxt 静态模板

保留官方 `pages/nuxt` 模板的源码、配置和 npm 锁文件。`npm run build` 通过模板原有脚本执行 `nuxt generate`。 [上游快照](https://github.com/aliyun/alibabacloud-esa-er-templates/tree/0d818c812114ce127a1a2ef09dfbbddf98716ea4/pages/nuxt)

控制台选择 `master`、Node.js `22.x`，根目录填写 `public-projects/esa-nuxt-static`，构建命令填写 `npm run build`。安装和静态资源设置沿用模板的 `esa.jsonc`。

验收最终 ZIP 包含预渲染静态资源，控制台不进入 PCG SSR 打包。发布后用仓库探针验证首页、两个预渲染页面、缺失路径以及首页引用的同源脚本和样式。

```sh
node scripts/probe-public.mjs public-projects/esa-nuxt-static https://<部署域名>
```
