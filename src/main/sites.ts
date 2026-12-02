import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { LocalSite, ToolError } from './types';

export interface SiteSummary {
	id: string;
	name: string;
	domain: string;
	url: string;
	path: string;
	wpPath: string;
	status: string;
	phpVersion: string | null;
	mysqlVersion: string | null;
	webServer: string | null;
	multisite: boolean;
}

export function expandHome(p: string): string {
	return p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p;
}

export function summarizeSite(site: LocalSite, status: string): SiteSummary {
	const services = site.services ?? {};
	const webServer = Object.keys(services).find((k) => services[k]?.role === 'http') ?? null;
	return {
		id: site.id,
		name: site.name,
		domain: site.domain,
		url: site.url ?? `http://${site.domain}`,
		path: expandHome(site.path),
		wpPath: expandHome(site.paths?.webRoot ?? path.join(site.path, 'app/public')),
		status,
		phpVersion: services.php?.version ?? null,
		mysqlVersion: services.mysql?.version ?? null,
		webServer,
		multisite: !!site.multiSite && site.multiSite !== 'ms-none',
	};
}

/**
 * Canonical path: symlinks resolved and on-disk letter case (realpathSync.native). For a path that
 * doesn't exist yet, canonicalize the nearest existing ancestor and re-append the rest.
 */
function canonical(p: string): string {
	let current = path.resolve(p);
	const rest: string[] = [];
	for (;;) {
		try {
			return path.join(fs.realpathSync.native(current), ...rest);
		} catch {
			const parent = path.dirname(current);
			if (parent === current) return path.resolve(p);
			rest.unshift(path.basename(current));
			current = parent;
		}
	}
}

function listing(sites: LocalSite[]): string {
	return sites.map((s) => `- ${s.name} (id: ${s.id}, domain: ${s.domain})`).join('\n');
}

/**
 * Find exactly one site for `query`: id, then domain/name (case-insensitive; a hit on more than
 * one site is an error, never first-match), then an absolute path inside a site's folder.
 */
export function resolveSite(sites: LocalSite[], query: string): LocalSite {
	const q = query.trim();
	const byId = sites.find((s) => s.id === q);
	if (byId) return byId;

	const lower = q.toLowerCase();
	const byLabel = sites.filter((s) => s.domain?.toLowerCase() === lower || s.name?.toLowerCase() === lower);
	if (byLabel.length === 1) return byLabel[0];
	if (byLabel.length > 1) {
		throw new ToolError(`"${q}" matches more than one Local site. Use the id instead:\n${listing(byLabel)}`);
	}

	if (path.isAbsolute(expandHome(q))) {
		const target = canonical(expandHome(q));
		const owners = sites
			.map((s) => ({ site: s, root: canonical(expandHome(s.path)) }))
			.filter(({ root }) => target === root || target.startsWith(root + path.sep));
		if (owners.length > 0) {
			// Nested site folders: the deepest root owns the path. Equal depth = same folder = ambiguous.
			const depth = Math.max(...owners.map((o) => o.root.length));
			const deepest = owners.filter((o) => o.root.length === depth).map((o) => o.site);
			if (deepest.length > 1) {
				throw new ToolError(`"${q}" is inside more than one Local site folder. Use the id instead:\n${listing(deepest)}`);
			}
			return deepest[0];
		}
	}

	throw new ToolError(`No Local site matches "${q}". Available sites:\n${listing(sites) || '(none)'}`);
}

export function assertRunning(status: string, site: LocalSite): void {
	if (status !== 'running') {
		throw new ToolError(`Site ${site.name} is not running — call start_site first (current status: ${status})`);
	}
}
