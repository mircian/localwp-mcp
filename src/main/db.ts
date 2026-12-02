import * as fs from 'fs';
import * as path from 'path';
import { assertRunning } from './sites';
import { LocalServices, LocalSite } from './types';

export interface DbCredentials {
	host: string;
	port: number | null;
	socket: string | null;
	user: string;
	password: string;
	database: string;
	tablePrefix: string;
}

export async function getDbCredentials(svc: LocalServices, site: LocalSite): Promise<DbCredentials> {
	assertRunning(svc.getStatus(site), site);
	const socketPath = path.join(svc.runDataPath, site.id, 'mysql', 'mysqld.sock');
	return {
		host: 'localhost',
		port: site.services?.mysql?.ports?.MYSQL?.[0] ?? null,
		socket: fs.existsSync(socketPath) ? socketPath : null,
		user: site.mysql.user,
		password: site.mysql.password,
		database: site.mysql.database,
		tablePrefix: await svc.getTablePrefix(site),
	};
}
