// npm test：原生构建；EFC_CONSOLE_APP_DIR / EFC_CONSOLE_RUNTIME_DIR 指向本地副本或 ZIP 解压目录。
import { fileURLToPath } from 'node:url';
process.env.EFC_CONSOLE_PROJECT_DIR = fileURLToPath(new URL('.', import.meta.url));
await import('../scripts/console-framework.test.mjs');
