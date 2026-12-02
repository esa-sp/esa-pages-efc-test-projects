// 显式 server：无需依赖待讨论的 Astro static+adapter 识别改造。
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
export default defineConfig({ output: 'server', adapter: node({ mode: 'standalone' }) });
