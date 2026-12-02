import { handleConsole } from '../../../console-scenarios.mjs';
export const prerender = false;
// Astro 忽略下划线目录；通过动态段保留对外 /__console/<场景>。
export const GET = ({ params, url }: { params: Record<string, string | undefined>; url: URL }) => params.console === '__console'
  ? handleConsole(url)
  : new Response(null, { status: 404 });
