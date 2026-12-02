import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getDbCredentials } from './db';
import { resolveSite, summarizeSite } from './sites';
import { LocalServices, ToolError } from './types';
import { runWpCli } from './wpcli';

export const SERVER_NAME = 'local-wp';
export const SERVER_VERSION = '0.1.0';

const SITE_DESC =
	'Site id, domain, or name (case-insensitive), or an absolute path inside the site folder (e.g. your current working directory).';

type ToolResult = {
	content: Array<{ type: 'text'; text: string }>;
	structuredContent?: Record<string, unknown>;
	isError?: boolean;
};

async function handle(fn: () => Promise<unknown>): Promise<ToolResult> {
	try {
		const value = await fn();
		const structured = (Array.isArray(value) ? { sites: value } : value) as Record<string, unknown>;
		return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }], structuredContent: structured };
	} catch (e: any) {
		const text = e instanceof ToolError ? e.message : `Unexpected error: ${e?.message ?? String(e)}`;
		return { isError: true, content: [{ type: 'text', text }] };
	}
}

export function createMcpServer(svc: LocalServices): McpServer {
	const server = new McpServer(
		{ name: SERVER_NAME, version: SERVER_VERSION },
		{
			instructions:
				'Controls LocalWP sites on this machine. Pass your current working directory as `site` when working inside a site folder. ' +
				'wp_cli and get_db_credentials need the site running: call start_site first if they report it is not running.',
		},
	);
	const find = (site: string) => resolveSite(svc.getSites(), site);
	const siteArg = { site: z.string().min(1).describe(SITE_DESC) };
	// The SDK's generic zod inference trips TS2589 ("excessively deep"); handler args are typed by hand instead.
	const tool = server.registerTool.bind(server) as unknown as (
		name: string,
		config: { description: string; inputSchema?: Record<string, z.ZodTypeAny> },
		cb: (args: any) => Promise<ToolResult>,
	) => void;

	tool(
		'list_sites',
		{ description: 'List all Local sites with status, URL, path and PHP/MySQL versions.' },
		() => handle(async () => svc.getSites().map((s) => summarizeSite(s, svc.getStatus(s)))),
	);

	tool(
		'get_site',
		{ description: 'Get one Local site: status, URL, folder, WordPress path, versions, multisite.', inputSchema: siteArg },
		({ site }: { site: string }) => handle(async () => { const s = find(site); return summarizeSite(s, svc.getStatus(s)); }),
	);

	tool(
		'start_site',
		{ description: 'Start a Local site (no-op if already running). Waits until it has started.', inputSchema: siteArg },
		({ site }: { site: string }) =>
			handle(async () => {
				const s = find(site);
				if (svc.getStatus(s) !== 'running') await svc.start(s);
				return { site: s.name, status: svc.getStatus(s) };
			}),
	);

	tool(
		'stop_site',
		{ description: 'Stop a Local site (no-op if already stopped). Waits until it has stopped.', inputSchema: siteArg },
		({ site }: { site: string }) =>
			handle(async () => {
				const s = find(site);
				if (svc.getStatus(s) !== 'halted') await svc.stop(s);
				return { site: s.name, status: svc.getStatus(s) };
			}),
	);

	tool(
		'restart_site',
		{ description: 'Restart a Local site (starts it if stopped).', inputSchema: siteArg },
		({ site }: { site: string }) =>
			handle(async () => {
				const s = find(site);
				if (svc.getStatus(s) !== 'halted') await svc.stop(s);
				await svc.start(s);
				return { site: s.name, status: svc.getStatus(s) };
			}),
	);

	tool(
		'get_db_credentials',
		{
			description:
				'MySQL credentials for a running site: host, port, socket, user, password, database, table prefix.',
			inputSchema: siteArg,
		},
		({ site }: { site: string }) => handle(async () => getDbCredentials(svc, find(site))),
	);

	tool(
		'wp_cli',
		{
			description:
				'Run a WP-CLI command on a running site using Local\'s own PHP and MySQL. Pass arguments as an array without the leading "wp", ' +
				'e.g. ["plugin", "list", "--format=json"]. Returns exitCode, stdout, stderr. A non-zero exit code is a normal result.',
			inputSchema: {
				...siteArg,
				args: z.array(z.string()).min(1).describe('WP-CLI arguments, without "wp".'),
				timeoutSeconds: z.number().int().min(1).max(3600).optional().describe('Default 120.'),
			},
		},
		({ site, args, timeoutSeconds }: { site: string; args: string[]; timeoutSeconds?: number }) => handle(async () => runWpCli(svc, find(site), args, timeoutSeconds ?? 120)),
	);

	return server;
}
