import type { LocalSite } from '../src/main/types';

export function makeSite(over: Partial<LocalSite> = {}): LocalSite {
	const id = over.id ?? 'site1';
	const path = over.path ?? `/tmp/local-sites/${id}`;
	return {
		id,
		name: 'Site One',
		domain: 'site-one.local',
		path,
		paths: { webRoot: `${path}/app/public` },
		mysql: { database: 'local', user: 'root', password: 'root' },
		services: {
			php: { role: 'php', version: '8.2.10' },
			mysql: { role: 'db', version: '8.0.35', ports: { MYSQL: [10011] } },
			nginx: { role: 'http', version: '1.26.1', ports: { HTTP: [10010] } },
		},
		...over,
	};
}
