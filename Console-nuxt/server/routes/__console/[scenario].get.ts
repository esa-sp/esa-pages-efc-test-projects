import { handleConsole } from '../../../console-scenarios.mjs';
export default defineEventHandler(event => handleConsole(getRequestURL(event)));
