import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { getDbCredentials } from '../src/main/db';
import { fakeServices } from './svc-fake';
import { makeSite } from './fakes';

const site = makeSite({ id: 'dbsite' });

describe('getDbCredentials', () => {
	it('returns port, prefix and socket when sock file exists', async () => {
		const run = fs.mkdtempSync(path.join(os.tmpdir(), 'local-run-'));
		fs.mkdirSync(path.join(run, 'dbsite/mysql'), { recursive: true });
		fs.writeFileSync(path.join(run, 'dbsite/mysql/mysqld.sock'), '');
		const creds = await getDbCredentials(fakeServices({ runDataPath: run, sites: [site] }), site);
		expect(creds).toEqual({
			host: 'localhost', port: 10011, socket: path.join(run, 'dbsite/mysql/mysqld.sock'),
			user: 'root', password: 'root', database: 'local', tablePrefix: 'wp_',
		});
	});
	it('socket null when missing', async () => {
		expect((await getDbCredentials(fakeServices({ sites: [site] }), site)).socket).toBeNull();
	});
	it('not-running ToolError', async () => {
		await expect(getDbCredentials(fakeServices({ status: 'halted', sites: [site] }), site)).rejects.toThrow(/not running/);
	});
});
