import * as React from 'react';
import type * as LocalRenderer from '@getflywheel/local/renderer';
import { McpPreferences } from './renderer/McpPreferences';

export default function (context: LocalRenderer.AddonRendererContext): void {
	context.hooks.addFilter('preferencesMenuItems', (items: LocalRenderer.AddonSettingsItem[]) => [
		...items,
		{
			path: 'mcp-server',
			displayName: 'MCP Server',
			sections: () => <McpPreferences />,
			onApply: () => {},
		},
	]);
}
