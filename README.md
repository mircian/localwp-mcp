# Local MCP Server add-on

A [Local](https://localwp.com/) add-on that runs an MCP server, so Claude Code and other MCP clients can control your Local sites:

| Tool | What it does |
|------|--------------|
| `list_sites` / `get_site` | Status, URL, folder, WordPress path, PHP/MySQL versions |
| `start_site` / `stop_site` / `restart_site` | Same as Local's buttons; Local's UI stays in sync |
| `wp_cli` | Runs WP-CLI with Local's own PHP and MySQL; returns `exitCode`, `stdout`, `stderr` |
| `get_db_credentials` | Host, port, socket, user, password, database, table prefix |

`site` accepts an id, domain, name, or any absolute path inside the site folder.

## Install (development)

```bash
npm install
npm run build
npm run link   # symlinks into ~/Library/Application Support/Local/addons
```

Restart Local, enable **MCP Server** under Add-ons, then open **Preferences → MCP Server** and run the command it shows:

```bash
claude mcp add --scope user --transport http local-wp http://127.0.0.1:47827/mcp --header "Authorization: Bearer <token>"
```

## Security

Listens on `127.0.0.1` only, requires the bearer token on every request, and rejects requests whose `Host` isn't `127.0.0.1`/`localhost` (DNS-rebinding protection). Settings live in `~/Library/Application Support/Local/local-addon-mcp.json` (mode 600).

## Tests

```bash
npm test
```
