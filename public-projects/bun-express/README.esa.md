# Bun 安装 Express

复用 Google Cloud Express 样例的服务源码和探针。应用依赖由 Bun 按 `bun.lock` 安装，FC 使用 Node.js 启动入口。 [源码与许可来源](../google-cloud-express/README.esa.md)

控制台选择 `master`、Node.js `22.x`，根目录填写 `public-projects/bun-express`。保留 `esa.jsonc` 的安装命令。验收日志包含 Bun 安装依赖，发布后首页返回 `Hello World!`，缺失路径返回 404。

```sh
node scripts/probe-public.mjs public-projects/bun-express https://<部署域名>
```
