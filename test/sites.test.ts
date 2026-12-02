import { describe, it, expect, beforeAll } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { resolveSite, summarizeSite } from '../src/main/sites';
import { makeSite } from './fakes';

let root: string;
let a: ReturnType<typeof makeSite>;
let b: ReturnType<typeof makeSite>;
let c: ReturnType<typeof makeSite>;

beforeAll(() => {
	root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'local-mcp-')));
	a = makeSite({ id: 'aaa', name: 'Alpha', domain: 'alpha.local', path: path.join(root, 'alpha') });
	b = makeSite({ id: 'bbb', name: 'Shared', domain: 'beta.local', path: path.join(root, 'beta') });
	c = makeSite({ id: 'ccc', name: 'shared', domain: 'gamma.local', path: path.join(root, 'gamma') });
	for (const s of [a, b, c]) fs.mkdirSync(path.join(s.path, 'app/public/wp-content/plugins/foo'), { recursive: true });
	fs.symlinkSync(path.join(a.path, 'app/public'), path.join(root, 'link-to-alpha'));
});

describe('resolveSite', () => {
	it('resolves by id', () => expect(resolveSite([a, b, c], 'bbb').id).toBe('bbb'));
	it('resolves by domain case-insensitively', () => expect(resolveSite([a, b, c], 'ALPHA.local').id).toBe('aaa'));
	it('resolves by name', () => expect(resolveSite([a, b, c], 'alpha').id).toBe('aaa'));
	it('ambiguous name lists both ids', () => {
		expect(() => resolveSite([a, b, c], 'Shared')).toThrow(/bbb[\s\S]*ccc/);
	});
	it('resolves path inside wp-content/plugins to owning site', () => {
		expect(resolveSite([a, b, c], path.join(b.path, 'app/public/wp-content/plugins/foo')).id).toBe('bbb');
	});
	it('resolves through symlink', () => {
		expect(resolveSite([a, b, c], path.join(root, 'link-to-alpha/wp-content')).id).toBe('aaa');
	});
	it('path outside all sites is not found and lists site names', () => {
		expect(() => resolveSite([a, b, c], os.homedir())).toThrow(/No Local site matches[\s\S]*Alpha/);
	});
	it('path differing only in letter case resolves (case-insensitive APFS)', () => {
		expect(resolveSite([a, b, c], path.join(a.path, 'APP/Public/wp-content').toUpperCase().replace(root.toUpperCase(), root)).id).toBe('aaa');
	});
	it('two sites sharing one folder is ambiguous, not first-match', () => {
		const dup = makeSite({ id: 'ddd', name: 'Dup', domain: 'dup.local', path: a.path });
		expect(() => resolveSite([a, dup], path.join(a.path, 'app/public'))).toThrow(/more than one[\s\S]*aaa[\s\S]*ddd/);
	});
	it('not-yet-existing path under a symlink resolves', () => {
		expect(resolveSite([a, b, c], path.join(root, 'link-to-alpha/wp-content/plugins/new-plugin')).id).toBe('aaa');
	});
	it('a domain that is also another site\'s name is ambiguous', () => {
		const x = makeSite({ id: 'x1', name: 'beta.local', domain: 'x.local', path: path.join(root, 'x') });
		expect(() => resolveSite([b, x], 'beta.local')).toThrow(/more than one/);
	});
	it('unknown name is not found', () => expect(() => resolveSite([a], 'nope')).toThrow(/No Local site matches "nope"/));
});

describe('summarizeSite', () => {
	it('picks nginx and php version', () => {
		const s = summarizeSite(a, 'running');
		expect(s).toMatchObject({
			id: 'aaa', name: 'Alpha', url: 'http://alpha.local', status: 'running',
			phpVersion: '8.2.10', mysqlVersion: '8.0.35', webServer: 'nginx',
			wpPath: path.join(a.path, 'app/public'), multisite: false,
		});
	});
	it('detects multisite', () => {
		expect(summarizeSite(makeSite({ multiSite: 'ms-subdir' }), 'halted').multisite).toBe(true);
		expect(summarizeSite(makeSite({ multiSite: 'ms-none' }), 'halted').multisite).toBe(false);
	});
});
