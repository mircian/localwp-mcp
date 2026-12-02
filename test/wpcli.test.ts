import { describe, it, expect } from 'vitest';
import { runWpCli } from '../src/main/wpcli';
import { fakeServices } from './svc-fake';
import { makeSite } from './fakes';

const site = makeSite();
// The fake descriptor runs `node <args>`, so args are node flags/scripts.
const node = (code: string) => ['-e', code];

describe('runWpCli', () => {
	it('captures exit code 3 and separate stderr', async () => {
		const r = await runWpCli(fakeServices(), site, node('process.stdout.write("out");process.stderr.write("err");process.exit(3)'));
		expect(r).toMatchObject({ exitCode: 3, stdout: 'out', stderr: 'err', timedOut: false, truncated: false });
	});

	it('times out a hanging process', async () => {
		const r = await runWpCli(fakeServices(), site, node('setInterval(()=>{},1000)'), 1);
		expect(r.timedOut).toBe(true);
		expect(r.exitCode).toBeNull();
	});

	it('truncates >1MB stdout', async () => {
		const r = await runWpCli(fakeServices(), site, node('process.stdout.write("x".repeat(3*1024*1024))'));
		expect(r.truncated).toBe(true);
		expect(r.stdout.length).toBe(1024 * 1024);
		expect(r.exitCode).toBe(0);
	});

	it('stdin is closed so a stdin reader exits', async () => {
		const r = await runWpCli(fakeServices(), site, node('process.stdin.on("end",()=>{console.log("eof");process.exit(0)});process.stdin.resume()'), 5);
		expect(r).toMatchObject({ exitCode: 0, timedOut: false });
		expect(r.stdout.trim()).toBe('eof');
	});

	it('throws not-running ToolError when status halted', async () => {
		await expect(runWpCli(fakeServices({ status: 'halted' }), site, ['--version'])).rejects.toThrow(
			'Site Site One is not running — call start_site first',
		);
	});

	it('falls back to runWpCli when buildSpawnDescriptor is missing', async () => {
		const ok = fakeServices({ buildSpawnDescriptor: undefined, runWpCli: async () => 'hello' });
		expect(await runWpCli(ok, site, ['x'])).toMatchObject({ exitCode: 0, stdout: 'hello', degraded: expect.any(String) });
		const bad = fakeServices({ buildSpawnDescriptor: undefined, runWpCli: async () => { throw new Error('boom'); } });
		expect(await runWpCli(bad, site, ['x'])).toMatchObject({ exitCode: 1, stderr: expect.stringContaining('boom') });
	});

	it('timeout kills grandchildren holding the pipes', async () => {
		const t0 = Date.now();
		const r = await runWpCli(fakeServices(), site, node('require("child_process").spawn("sleep",["12"],{stdio:"inherit"});setInterval(()=>{},1000)'), 1);
		expect(r.timedOut).toBe(true);
		expect(Date.now() - t0).toBeLessThan(8000);
	});
});
