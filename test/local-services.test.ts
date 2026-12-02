import { describe, it, expect, vi } from 'vitest';
import { createLocalServices } from '../src/main/local-services';
import { makeSite } from './fakes';

function fakeCradle(overrides: Record<string, any> = {}) {
	const site = makeSite();
	return {
		siteData: { getSites: () => ({ [site.id]: site }), getSite: (id: string) => (id === site.id ? site : null) },
		siteProcessManager: { start: vi.fn(async () => {}), stop: vi.fn(async () => {}), getSiteStatus: () => 'halted' },
		wpCli: { run: vi.fn(async () => 'out') },
		siteDatabase: { getTablePrefix: async () => 'wp_' },
		...overrides,
	};
}

describe('createLocalServices', () => {
	it('records missing methods and exposes sites as an array', () => {
		const svc = createLocalServices(fakeCradle(), { localVersion: '10.2.0', userDataPath: '/u' });
		expect(svc.missing).toEqual(['wpCli.buildSpawnDescriptor']);
		expect(svc.buildSpawnDescriptor).toBeUndefined();
		expect(svc.getSites().map((s) => s.id)).toEqual(['site1']);
		expect(svc.runDataPath).toBe('/u/run');
	});

	it('throws a ToolError naming the missing service and version', async () => {
		const svc = createLocalServices(fakeCradle({ siteProcessManager: undefined }), { localVersion: '10.2.0', userDataPath: '/u' });
		expect(svc.missing).toContain('siteProcessManager.start');
		await expect(svc.start(makeSite())).rejects.toThrow('Local 10.2.0 is missing siteProcessManager.start');
	});

	it('passes the Local Site instance from siteData.getSite to Local calls', async () => {
		const cradle = fakeCradle();
		const svc = createLocalServices(cradle, { localVersion: '10.2.0', userDataPath: '/u' });
		await svc.start(makeSite());
		expect(cradle.siteProcessManager.start).toHaveBeenCalledWith(cradle.siteData.getSite('site1'));
	});
});
