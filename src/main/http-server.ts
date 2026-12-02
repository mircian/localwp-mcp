import * as http from 'http';
import { timingSafeEqual } from 'crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

export const HOST = '127.0.0.1';
export const MCP_PATH = '/mcp';
const MAX_BODY = 4 * 1024 * 1024;

export interface RunningServer {
	port: number;
	address: string;
	close(): Promise<void>;
}

function send(res: http.ServerResponse, code: number, message: string): void {
	if (res.headersSent) return;
	res.writeHead(code, { 'content-type': 'application/json' });
	res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

function tokenOk(header: string | undefined, token: string): boolean {
	const m = /^Bearer (.+)$/.exec(header ?? '');
	if (!m) return false;
	const a = Buffer.from(m[1]);
	const b = Buffer.from(token);
	return a.length === b.length && timingSafeEqual(a, b);
}

function readJson(req: http.IncomingMessage): Promise<unknown> {
	return new Promise((resolve, reject) => {
		let size = 0;
		const chunks: Buffer[] = [];
		req.on('data', (c: Buffer) => {
			size += c.length;
			if (size > MAX_BODY) {
				reject(new Error('Request body too large'));
				req.destroy();
				return;
			}
			chunks.push(c);
		});
		req.on('end', () => {
			try {
				resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined);
			} catch {
				reject(new Error('Invalid JSON'));
			}
		});
		req.on('error', reject);
	});
}

/**
 * Stateless MCP Streamable HTTP endpoint on 127.0.0.1. Each request gets a fresh McpServer +
 * transport, so there's no session state to leak or expire.
 */
export function startHttpServer(opts: { port: number; token: string; makeServer: () => McpServer }): Promise<RunningServer> {
	const server = http.createServer(async (req, res) => {
		const url = new URL(req.url ?? '/', 'http://localhost');
		if (url.pathname !== MCP_PATH) return send(res, 404, 'Not found');

		const port = (server.address() as any)?.port;
		const allowedHosts = [`127.0.0.1:${port}`, `localhost:${port}`];
		if (!allowedHosts.includes(String(req.headers.host ?? '').toLowerCase())) return send(res, 403, 'Forbidden host');
		if (!tokenOk(req.headers.authorization, opts.token)) return send(res, 401, 'Unauthorized');

		let body: unknown;
		if (req.method === 'POST') {
			try {
				body = await readJson(req);
			} catch (e: any) {
				return send(res, 400, e.message);
			}
		}

		const mcp = opts.makeServer();
		const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
		res.on('close', () => {
			transport.close().catch(() => {});
			mcp.close().catch(() => {});
		});
		try {
			await mcp.connect(transport);
			await transport.handleRequest(req, res, body);
		} catch (e: any) {
			send(res, 500, `Internal error: ${e?.message ?? e}`);
		}
	});

	return new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(opts.port, HOST, () => {
			server.off('error', reject);
			const addr = server.address() as { port: number; address: string };
			resolve({
				port: addr.port,
				address: addr.address,
				close: () =>
					new Promise<void>((r) => {
						server.closeAllConnections?.();
						server.close(() => r());
					}),
			});
		});
	});
}
