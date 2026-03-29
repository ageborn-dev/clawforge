# ClawForge 🦞⚒️

Created by [Ageborn dev](https://github.com/ageborn-dev)

**MCP server that forges complete OpenClaw environments from natural language.**

Tell ClawForge what you want to automate. You describe your intent, the AI decomposes it into isolated sandboxed tasks, generates all OpenClaw configuration files, and prepares everything for review and deploy.

---

## What it does

- **Intent-driven** — describe in natural language what you want to automate
- **Sandboxed environments** — each task runs in complete isolation, no context collisions
- **Full file generation** — SOUL.md, MEMORY.md, HEARTBEAT.md, skill files, openclaw.config.json for   every sandbox
- **Human review first** — validate and inspect before exporting anything to disk
- **Any level** — beginner gets plain-language setup guides, expert gets raw files and CLI instructions

---

## Installation

```bash
git clone https://github.com/ageborn-dev/clawforge
cd clawforge
npm install
npm run build
```

---

## Usage with Claude Desktop

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "clawforge": {
      "command": "node",
      "args": ["/path/to/clawforge/dist/index.js"]
    }
  }
}
```

## Usage with Cursor / VS Code

Add to your MCP settings:

```json
{
  "clawforge": {
    "command": "node",
    "args": ["/path/to/clawforge/dist/index.js"]
  }
}
```

## HTTP mode (remote clients)

```powershell
$env:TRANSPORT="http"; $env:PORT="3456"; node dist/index.js
```

Then connect any MCP client to `http://127.0.0.1:3456/mcp`.

A `/health` endpoint is also available at `http://127.0.0.1:3456/health`.

---

## Tools

| Tool | Description |
|---|---|
| `clawforge_create_environment` | Create a new environment session to hold sandboxes |
| `clawforge_list_environments` | List all active environments on this machine |
| `clawforge_delete_environment` | Permanently delete an environment and all its sandboxes |
| `clawforge_add_sandbox` | Add a fully isolated sandboxed task to an environment |
| `clawforge_update_sandbox` | Replace all files in an existing sandbox with new content |
| `clawforge_remove_sandbox` | Remove a specific sandbox from an environment |
| `clawforge_list_sandboxes` | List all sandboxes in an environment with their IDs and file lists |
| `clawforge_validate_environment` | Check environment consistency before exporting |
| `clawforge_export_environment` | Get the full file tree ready to write to disk |
| `clawforge_get_setup_instructions` | Get a deploy guide in beginner or expert mode |

---

## Typical workflow

```
1. clawforge_create_environment    →  creates a session, returns env_id
2. clawforge_add_sandbox           →  AI generates and adds each sandboxed task
3. clawforge_list_sandboxes        →  review what was added
4. clawforge_update_sandbox        →  refine a specific sandbox if needed
5. clawforge_validate_environment  →  check all files are consistent
6. clawforge_export_environment    →  get the full file tree
7. clawforge_get_setup_instructions → beginner or expert deploy guide
```

---

## Sessions

Environments are stored locally at `~/.clawforge/sessions/` and expire after 24 hours.

---

## Requirements

- Node.js 20+
- OpenClaw installed on target machine (`curl -fsSL https://openclaw.ai/install.sh | bash`)
- An MCP-capable AI client (Claude Desktop, Cursor, VS Code, or any MCP-compatible host)

---

## License

MIT
