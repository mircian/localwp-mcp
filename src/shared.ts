export const IPC = {
	getState: 'local-mcp:get-state',
	regenerateToken: 'local-mcp:regenerate-token',
	setPort: 'local-mcp:set-port',
} as const;

export interface McpState {
	running: boolean;
	port: number;
	token: string;
	missing: string[];
	localVersion: string;
	error?: string;
}

export function setupCommand(port: number, token: string): string {
	return `claude mcp add --scope user --transport http local-wp http://127.0.0.1:${port}/mcp --header "Authorization: Bearer ${token}"`;
}
