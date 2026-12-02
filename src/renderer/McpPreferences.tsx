import * as React from 'react';
import { ipcAsync } from '@getflywheel/local/renderer';
import { IPC, McpState, setupCommand } from '../shared';

const box: React.CSSProperties = { padding: '16px 0', lineHeight: 1.6 };
const code: React.CSSProperties = {
	display: 'block', fontFamily: 'monospace', fontSize: 12, padding: 10, borderRadius: 4,
	background: 'rgba(127,127,127,0.12)', wordBreak: 'break-all', whiteSpace: 'pre-wrap', margin: '6px 0',
};
const button: React.CSSProperties = { marginRight: 8, padding: '4px 12px', cursor: 'pointer' };

export function McpPreferences(): JSX.Element {
	const [state, setState] = React.useState<McpState | null>(null);
	const [port, setPort] = React.useState('');
	const [reveal, setReveal] = React.useState(false);
	const [copied, setCopied] = React.useState(false);
	const [busy, setBusy] = React.useState(false);

	const apply = (s: McpState) => {
		setState(s);
		setPort(String(s.port));
	};
	React.useEffect(() => {
		ipcAsync(IPC.getState).then(apply);
	}, []);

	const run = async (channel: string, ...args: unknown[]) => {
		setBusy(true);
		try {
			apply(await ipcAsync(channel, ...args));
		} finally {
			setBusy(false);
		}
	};

	if (!state) return <div style={box}>Loading…</div>;

	const command = setupCommand(state.port, reveal ? state.token : '•'.repeat(16));
	const copy = async () => {
		await navigator.clipboard.writeText(setupCommand(state.port, state.token));
		setCopied(true);
		setTimeout(() => setCopied(false), 1500);
	};

	return (
		<div style={box}>
			<p>
				<strong>Status: </strong>
				{state.running ? `Running on http://127.0.0.1:${state.port}/mcp` : 'Not running'}
			</p>
			{state.error && <p style={{ color: '#d0372f' }}>{state.error}</p>}
			{state.missing.length > 0 && (
				<p style={{ color: '#b7791f' }}>
					Local {state.localVersion} is missing {state.missing.join(', ')}. Tools that need these will return errors.
				</p>
			)}

			<p><strong>Connect Claude Code</strong> — run this in a terminal:</p>
			<code style={code}>{command}</code>
			<button style={button} onClick={copy}>{copied ? 'Copied' : 'Copy command'}</button>
			<button style={button} onClick={() => setReveal(!reveal)}>{reveal ? 'Hide token' : 'Show token'}</button>
			<button style={button} disabled={busy} onClick={() => run(IPC.regenerateToken)}>Regenerate token</button>
			<p style={{ fontSize: 12, opacity: 0.75 }}>Regenerating the token disconnects existing clients; re-run the command above.</p>

			<p style={{ marginTop: 16 }}><strong>Port</strong></p>
			<input type="number" min={1024} max={65535} value={port} onChange={(e) => setPort(e.target.value)} style={{ width: 100, marginRight: 8 }} />
			<button style={button} disabled={busy || port === String(state.port)} onClick={() => run(IPC.setPort, Number(port))}>Save port</button>
		</div>
	);
}
