// Live check against the running add-on. Usage: node scripts/e2e.mjs [site]   (no site = list only)
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const { port, token } = JSON.parse(fs.readFileSync(path.join(os.homedir(), 'Library/Application Support/Local/local-addon-mcp.json'), 'utf8'));
const client = new Client({ name: 'e2e', version: '0' });
await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
const call = async (name, args = {}) => {
	const t0 = Date.now();
	const r = await client.callTool({ name, arguments: args });
	const body = r.isError ? `ERROR: ${r.content[0].text}` : JSON.stringify(r.structuredContent);
	console.log(`\n## ${name} ${JSON.stringify(args)} (${Date.now() - t0} ms)\n${body.replace(/"password":"[^"]*"/, '"password":"***"').slice(0, 800)}`);
	return r;
};
const site = process.argv[2];
if (!site) {
	const r = await call('list_sites');
	console.log('\n' + r.structuredContent.sites.map((s) => `${s.status.padEnd(8)} ${s.name} (${s.id})`).join('\n'));
} else {
	await call('get_site', { site });
	await call('start_site', { site });
	await call('wp_cli', { site, args: ['option', 'get', 'siteurl'] });
	await call('wp_cli', { site, args: ['plugin', 'list', '--status=active', '--field=name'] });
	await call('wp_cli', { site, args: ['no-such-command'] });
	const c = await call('get_db_credentials', { site });
	if (!c.isError) fs.writeFileSync(process.env.CREDS_OUT ?? '/dev/null', JSON.stringify(c.structuredContent));
	await call('stop_site', { site });
	await call('wp_cli', { site, args: ['option', 'get', 'siteurl'] });
}
await client.close();
