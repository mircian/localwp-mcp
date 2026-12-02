import * as path from 'path';
import { LocalServices, LocalSite, SpawnDescriptor, ToolError } from './types';

const REQUIRED: Array<[string, string]> = [
	['siteData', 'getSites'],
	['siteData', 'getSite'],
	['siteProcessManager', 'start'],
	['siteProcessManager', 'stop'],
	['siteProcessManager', 'getSiteStatus'],
	['wpCli', 'buildSpawnDescriptor'],
	['wpCli', 'run'],
	['siteDatabase', 'getTablePrefix'],
];

/**
 * Wraps Local's internal service container (getServiceContainer().cradle) behind a small,
 * testable interface. Probes every service/method we rely on so a Local update that renames
 * something degrades only the affected tools, with an explicit error.
 */
export function createLocalServices(
	cradle: any,
	opts: { localVersion: string; userDataPath: string },
): LocalServices {
	const has = (service: string, method: string): boolean => {
		try {
			return typeof cradle?.[service]?.[method] === 'function';
		} catch {
			return false; // Awilix throws on unregistered names
		}
	};
	const missing = REQUIRED.filter(([s, m]) => !has(s, m)).map(([s, m]) => `${s}.${m}`);

	const need = (service: string, method: string): any => {
		if (!has(service, method)) {
			throw new ToolError(`Local ${opts.localVersion} is missing ${service}.${method}`);
		}
		return cradle[service];
	};

	/** Local's own Site instance (what its services expect), falling back to our plain object. */
	const localSite = (site: LocalSite): any => {
		if (!has('siteData', 'getSite')) return site;
		return cradle.siteData.getSite(site.id) ?? site;
	};

	const svc: LocalServices = {
		localVersion: opts.localVersion,
		runDataPath: path.join(opts.userDataPath, 'run'),
		missing,
		getSites() {
			const sites = need('siteData', 'getSites').getSites() ?? {};
			return Object.values(sites) as LocalSite[];
		},
		getStatus(site) {
			return String(need('siteProcessManager', 'getSiteStatus').getSiteStatus(localSite(site)));
		},
		async start(site) {
			await need('siteProcessManager', 'start').start(localSite(site));
		},
		async stop(site) {
			await need('siteProcessManager', 'stop').stop(localSite(site));
		},
		async getTablePrefix(site) {
			return need('siteDatabase', 'getTablePrefix').getTablePrefix(localSite(site));
		},
	};

	if (has('wpCli', 'buildSpawnDescriptor')) {
		svc.buildSpawnDescriptor = (site: LocalSite, args: string[]): SpawnDescriptor =>
			cradle.wpCli.buildSpawnDescriptor(localSite(site), args);
	}
	if (has('wpCli', 'run')) {
		svc.runWpCli = async (site: LocalSite, args: string[]): Promise<string> =>
			String((await cradle.wpCli.run(localSite(site), args)) ?? '');
	}

	return svc;
}
