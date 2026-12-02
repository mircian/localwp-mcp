import { describe, it, expect } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpServer } from '../src/main/tools';
import { fakeServices } from './svc-fake';
import type { LocalServices } from '../src/main/types';

async function connect(svc: LocalServices) {
	const server = createMcpServer(svc);
	const [a, b] = InMemoryTransport.createLinkedPair();
	const client = new Client({ name: 'test', version: '0' });
	await Promise.all([server.connect(a), client.connect(b)]);
	return client;
}

describe('MCP tools', () => {
	it('lists 7 tools', async () => {
		const client = await connect(fakeServices());
		const { tools } = await client.listTools();
		expect(tools.map((t) => t.name).sort()).toEqual(
			['get_db_credentials', 'get_site', 'list_sites', 'restart_site', 'start_site', 'stop_site', 'wp_cli'],
		);
	});

	it('start_site on halted calls svc.start once and reports running', async () => {
		const svc = fakeServices({ status: 'halted' });
		const client = await connect(svc);
		const r: any = await client.callTool({ name: 'start_site', arguments: { site: 'site1' } });
		expect(svc.start).toHaveBeenCalledTimes(1);
		expect(r.structuredContent).toEqual({ site: 'Site One', status: 'running' });
	});

	it('start_site on running does not call start', async () => {
		const svc = fakeServices({ status: 'running' });
		const client = await connect(svc);
		await client.callTool({ name: 'start_site', arguments: { site: 'Site One' } });
		expect(svc.start).not.toHaveBeenCalled();
	});

	it('wp_cli on unknown site returns isError with site list', async () => {
		const client = await connect(fakeServices());
		const r: any = await client.callTool({ name: 'wp_cli', arguments: { site: 'nope', args: ['--version'] } });
		expect(r.isError).toBe(true);
		expect(r.content[0].text).toMatch(/No Local site matches "nope"[\s\S]*Site One/);
	});

	it('wp_cli runs and returns exit code', async () => {
		const client = await connect(fakeServices());
		const r: any = await client.callTool({ name: 'wp_cli', arguments: { site: 'site1', args: ['-e', 'console.log("hi")'] } });
		expect(r.structuredContent).toMatchObject({ exitCode: 0, stdout: 'hi\n' });
	});

	it('missing Local method surfaces as tool error', async () => {
		const svc = fakeServices({ start: async () => { throw new (await import('../src/main/types')).ToolError('Local 10.2.0 is missing siteProcessManager.start'); }, status: 'halted' });
		const client = await connect(svc);
		const r: any = await client.callTool({ name: 'start_site', arguments: { site: 'site1' } });
		expect(r.isError).toBe(true);
		expect(r.content[0].text).toContain('missing siteProcessManager.start');
	});
});
