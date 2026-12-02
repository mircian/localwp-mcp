import * as fs from 'fs';
import * as path from 'path';
import { randomBytes } from 'crypto';

export const DEFAULT_PORT = 47827;
export const SETTINGS_FILE = 'local-addon-mcp.json';

export interface Settings {
	port: number;
	token: string;
}

export function newToken(): string {
	return randomBytes(32).toString('hex');
}

export function loadSettings(dir: string): Settings {
	const file = path.join(dir, SETTINGS_FILE);
	try {
		const s = JSON.parse(fs.readFileSync(file, 'utf8'));
		if (Number.isInteger(s.port) && typeof s.token === 'string' && s.token.length >= 32) return { port: s.port, token: s.token };
	} catch {
		// first run or unreadable: fall through and create
	}
	const fresh = { port: DEFAULT_PORT, token: newToken() };
	saveSettings(dir, fresh);
	return fresh;
}

export function saveSettings(dir: string, s: Settings): void {
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, SETTINGS_FILE), JSON.stringify(s, null, 2), { mode: 0o600 });
}
