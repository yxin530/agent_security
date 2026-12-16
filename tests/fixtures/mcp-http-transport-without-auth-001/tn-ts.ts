import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
function authMiddleware(req, res, next) { next(); }
const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
