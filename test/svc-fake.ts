import { vi } from 'vitest';
import type { LocalServices, LocalSite } from '../src/main/types';
import { makeSite } from './fakes';

export function fakeServices(over: Partial<LocalServices> & { sites?: LocalSite[]; status?: string } = {}): LocalServices {
	const sites = over.sites ?? [makeSite()];
	const state: Record<string, string> = Object.fromEntries(sites.map((s) => [s.id, over.status ?? 'running']));
	const svc: LocalServices = {
		localVersion: '10.2.0',
		runDataPath: '/nonexistent/run',
		missing: [],
		getSites: () => sites,
		getStatus: (s) => state[s.id],
		start: vi.fn(async (s: LocalSite) => { state[s.id] = 'running'; }),
		stop: vi.fn(async (s: LocalSite) => { state[s.id] = 'halted'; }),
		getTablePrefix: async () => 'wp_',
		buildSpawnDescriptor: (_s, args) => ({ command: process.execPath, args, env: { ...process.env } as Record<string, string>, cwd: process.cwd() }),
		...over,
	};
	return svc;
}
