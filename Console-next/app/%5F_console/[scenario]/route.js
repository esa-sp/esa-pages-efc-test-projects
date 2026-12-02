import { handleConsole } from '../../../console-scenarios.mjs';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
// Next 使用 %5F 转义首个下划线，公开路径仍为 /__console/<场景>。
export const GET = request => handleConsole(new URL(request.url));
