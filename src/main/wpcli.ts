import { spawn } from 'child_process';
import { assertRunning } from './sites';
import { LocalServices, LocalSite, ToolError } from './types';

export const MAX_OUTPUT = 1_048_576;
export const KILL_GRACE_MS = 5000;

export interface WpCliResult {
	exitCode: number | null;
	stdout: string;
	stderr: string;
	timedOut: boolean;
	truncated: boolean;
	degraded?: string;
}

class Capped {
	private chunks: Buffer[] = [];
	private size = 0;
	truncated = false;
	push(chunk: Buffer): void {
		const room = MAX_OUTPUT - this.size;
		if (room <= 0) {
			this.truncated = true;
			return;
		}
		if (chunk.length > room) {
			this.truncated = true;
			chunk = chunk.subarray(0, room);
		}
		this.chunks.push(chunk);
		this.size += chunk.length;
	}
	toString(): string {
		return Buffer.concat(this.chunks).toString('utf8');
	}
}

/**
 * Run WP-CLI with exactly the command/env Local itself would use (wpCli.buildSpawnDescriptor),
 * but under our own process control: separate streams, real exit code, enforced timeout.
 */
export async function runWpCli(
	svc: LocalServices,
	site: LocalSite,
	args: string[],
	timeoutSeconds = 120,
): Promise<WpCliResult> {
	assertRunning(svc.getStatus(site), site);

	if (!svc.buildSpawnDescriptor) {
		if (!svc.runWpCli) {
			throw new ToolError(`Local ${svc.localVersion} is missing wpCli.buildSpawnDescriptor and wpCli.run`);
		}
		const degraded = `Local ${svc.localVersion} has no wpCli.buildSpawnDescriptor; used wpCli.run (no stderr split, exit code is 0/1, no timeout).`;
		try {
			const stdout = await svc.runWpCli(site, args);
			return { exitCode: 0, stdout, stderr: '', timedOut: false, truncated: false, degraded };
		} catch (e: any) {
			const stderr = [e?.stderr, e?.message].filter(Boolean).join('\n');
			return { exitCode: 1, stdout: String(e?.stdout ?? ''), stderr, timedOut: false, truncated: false, degraded };
		}
	}

	const d = svc.buildSpawnDescriptor(site, args);
	return new Promise<WpCliResult>((resolve, reject) => {
		// detached: own process group, so a timeout can kill PHP *and* anything it spawned
		// (mysql client, pager, exec()) — those inherit our pipes and would otherwise hold them open.
		const child = spawn(d.command, d.args, { env: d.env, cwd: d.cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
		const out = new Capped();
		const err = new Capped();
		let timedOut = false;
		let settled = false;
		const timers: NodeJS.Timeout[] = [];

		const killGroup = (signal: NodeJS.Signals) => {
			try {
				if (child.pid) process.kill(-child.pid, signal);
			} catch {
				// group already gone
			}
		};
		const finish = (code: number | null) => {
			if (settled) return;
			settled = true;
			timers.forEach(clearTimeout);
			resolve({
				exitCode: timedOut ? null : code,
				stdout: out.toString(),
				stderr: err.toString(),
				timedOut,
				truncated: out.truncated || err.truncated,
			});
		};

		child.stdout.on('data', (c: Buffer) => out.push(c));
		child.stderr.on('data', (c: Buffer) => err.push(c));

		timers.push(
			setTimeout(() => {
				timedOut = true;
				killGroup('SIGTERM');
				timers.push(
					setTimeout(() => {
						killGroup('SIGKILL');
						// Hard deadline: never depend on 'close' once we've killed everything.
						timers.push(
							setTimeout(() => {
								child.stdout.destroy();
								child.stderr.destroy();
								finish(null);
							}, 1000),
						);
					}, KILL_GRACE_MS),
				);
			}, timeoutSeconds * 1000),
		);

		child.on('error', (e) => {
			if (settled) return;
			settled = true;
			timers.forEach(clearTimeout);
			reject(new ToolError(`Could not start WP-CLI (${d.command}): ${e.message}`));
		});
		child.on('close', (code) => finish(code));
	});
}
