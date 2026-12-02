import * as LocalMain from '@getflywheel/local/main';
import { createLocalServices } from './main/local-services';
import { RunningServer, startHttpServer } from './main/http-server';
import { loadSettings, newToken, saveSettings, Settings } from './main/settings';
import { createMcpServer } from './main/tools';
import { LocalServices } from './main/types';
import { IPC, McpState } from './shared';


export default function (context: LocalMain.AddonMainContext): void {
	const { electron } = context;
	const app = electron.app;
	const userDataPath: string = context.environment?.userDataPath ?? app.getPath('userData');
	const localVersion: string = String(context.environment?.version ?? app.getVersion());
	const cradle: any = LocalMain.getServiceContainer().cradle;
	const log = (level: 'info' | 'warn' | 'error', message: string) => {
		try {
			cradle.localLogger[level](`[local-addon-mcp] ${message}`);
		} catch {
			console[level === 'info' ? 'log' : level](`[local-addon-mcp] ${message}`);
		}
	};

	const services: LocalServices = createLocalServices(cradle, { localVersion, userDataPath });
	if (services.missing.length) {
		log('warn', `Local ${localVersion} is missing: ${services.missing.join(', ')}. Affected tools will return errors.`);
	}

	let settings: Settings = loadSettings(userDataPath);
	let running: RunningServer | undefined;
	let error: string | undefined;

	const start = async () => {
		error = undefined;
		try {
			running = await startHttpServer({ port: settings.port, token: settings.token, makeServer: () => createMcpServer(services) });
			log('info', `MCP server listening on http://127.0.0.1:${running.port}/mcp`);
		} catch (e: any) {
			running = undefined;
			error = e?.code === 'EADDRINUSE' ? `Port ${settings.port} is already in use. Pick another port.` : String(e?.message ?? e);
			log('error', `Could not start MCP server: ${error}`);
		}
	};
	const restart = async () => {
		await running?.close();
		running = undefined;
		await start();
	};
	const state = (): McpState => ({
		running: !!running,
		port: settings.port,
		token: settings.token,
		missing: services.missing,
		localVersion,
		error,
	});

	LocalMain.addIpcAsyncListener(IPC.getState, async () => state());
	LocalMain.addIpcAsyncListener(IPC.regenerateToken, async () => {
		settings = { ...settings, token: newToken() };
		saveSettings(userDataPath, settings);
		await restart();
		return state();
	});
	LocalMain.addIpcAsyncListener(IPC.setPort, async (port: unknown) => {
		const p = Number(port);
		if (!Number.isInteger(p) || p < 1024 || p > 65535) {
			return { ...state(), error: 'Port must be a whole number between 1024 and 65535.' };
		}
		settings = { ...settings, port: p };
		saveSettings(userDataPath, settings);
		await restart();
		return state();
	});

	app.on('will-quit', () => {
		running?.close().catch(() => {});
	});

	void start();
}
