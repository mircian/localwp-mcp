import { describe, it, expect, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as http from 'http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startHttpServer } from '../src/main/http-server';
import { loadSettings, saveSettings } from '../src/main/settings';
import { createMcpServer } from '../src/main/tools';
import { fakeServices } from './svc-fake';

const TOKEN = 'a'.repeat(64);
let handle: { close(): Promise<void>; port: number } | undefined;
afterEach(async () => { await handle?.close(); handle = undefined; });

async function boot() {
	handle = await startHttpServer({ port: 0, token: TOKEN, makeServer: () => createMcpServer(fakeServices()) });
	return handle.port;
}

function raw(port: number, headers: Record<string, string>): Promise<number> {
	return new Promise((resolve, reject) => {
		const req = http.request({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: { 'content-type': 'application/json', ...headers } }, (res) => { res.resume(); resolve(res.statusCode!); });
		req.on('error', reject);
		req.end('{}');
	});
}

describe('http server', () => {
	it('401 without token', async () => {
		const port = await boot();
		expect(await raw(port, {})).toBe(401);
		expect(await raw(port, { authorization: 'Bearer wrong' })).toBe(401);
	});

	it('403 with foreign Host header', async () => {
		const port = await boot();
		expect(await raw(port, { authorization: `Bearer ${TOKEN}`, host: `evil.example:${port}` })).toBe(403);
	});

	it('404 on other paths', async () => {
		const port = await boot();
		const code = await new Promise<number>((r) => http.get({ host: '127.0.0.1', port, path: '/' }, (res) => { res.resume(); r(res.statusCode!); }));
		expect(code).toBe(404);
	});

	it('initialize + tools/list round-trip with token', async () => {
		const port = await boot();
		const client = new Client({ name: 't', version: '0' });
		await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), {
			requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } },
		}));
		const { tools } = await client.listTools();
		expect(tools).toHaveLength(7);
		await client.close();
	});

	it('listens on loopback only', async () => {
		await boot();
		// address() of our server must be 127.0.0.1
		expect((handle as any).address).toBe('127.0.0.1');
	});
});

describe('settings', () => {
	it('settings persisted and reused', () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-mcp-settings-'));
		const first = loadSettings(dir);
		expect(first.port).toBe(47827);
		expect(first.token).toMatch(/^[0-9a-f]{64}$/);
		expect(loadSettings(dir)).toEqual(first);
		saveSettings(dir, { ...first, port: 50000 });
		expect(loadSettings(dir).port).toBe(50000);
	});
});
