export interface LocalSite {
	id: string;
	name: string;
	domain: string;
	path: string;
	url?: string;
	paths: { webRoot: string };
	multiSite?: string;
	mysql: { database: string; user: string; password: string };
	services: Record<string, { role?: string; version: string; ports?: Record<string, number[]> }>;
}

export interface SpawnDescriptor {
	command: string;
	args: string[];
	env: Record<string, string>;
	cwd: string;
}

export interface LocalServices {
	localVersion: string;
	/** ~/Library/Application Support/Local/run */
	runDataPath: string;
	/** Service methods Local doesn't provide, e.g. "wpCli.buildSpawnDescriptor" */
	missing: string[];
	getSites(): LocalSite[];
	getStatus(site: LocalSite): string;
	start(site: LocalSite): Promise<void>;
	stop(site: LocalSite): Promise<void>;
	buildSpawnDescriptor?(site: LocalSite, args: string[]): SpawnDescriptor;
	runWpCli?(site: LocalSite, args: string[]): Promise<string>;
	getTablePrefix(site: LocalSite): Promise<string>;
}

export class ToolError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'ToolError';
	}
}
