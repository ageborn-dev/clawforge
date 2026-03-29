import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  ValidateEnvironmentSchema,
  ExportEnvironmentSchema,
  GetSetupInstructionsSchema,
} from "../schemas/index.js";
import {
  validateEnvironment,
  exportEnvironment,
} from "../services/builder.js";
import { loadEnvironment } from "../services/storage.js";
import { McpToolResponse } from "../types.js";

export function registerExportTools(server: McpServer): void {
  server.registerTool(
    "clawforge_validate_environment",
    {
      title: "Validate Environment",
      description: `Check an environment for missing files or configuration issues before exporting.

Args:
  - env_id: Environment UUID

Returns: List of issues found, or confirmation that everything is valid.`,
      inputSchema: ValidateEnvironmentSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ env_id }: { env_id: string }): Promise<McpToolResponse> => {
      const issues = validateEnvironment(env_id);
      if (issues.length === 0) {
        const env = loadEnvironment(env_id);
        return {
          content: [{
            type: "text",
            text: `✅ Environment is valid. ${env?.sandboxes.length ?? 0} sandbox(es) ready to export.`,
          }],
        };
      }
      return {
        content: [{
          type: "text",
          text: `⚠️ Found ${issues.length} issue(s):\n\n${issues.map(i => `• ${i}`).join("\n")}`,
        }],
      };
    }
  );

  server.registerTool(
    "clawforge_export_environment",
    {
      title: "Export Environment",
      description: `Export the complete environment as a structured file tree.
Returns a JSON object where keys are file paths and values are file contents.
The client (Claude, Cursor, etc.) writes these files to the user's disk.

File structure exported:
  openclaw.json          — global gateway config (~/.openclaw/openclaw.json)
  README.md              — deployment summary with agent names, channels, and tasks
  {agent-name}/SOUL.md
  {agent-name}/MEMORY.md
  {agent-name}/HEARTBEAT.md
  {agent-name}/AGENTS.md
  {agent-name}/skills/{skill}/SKILL.md

Args:
  - env_id: Environment UUID

Returns: JSON with { files: { "path": "content", ... }, sandbox_count, intent }`,
      inputSchema: ExportEnvironmentSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ env_id }: { env_id: string }): Promise<McpToolResponse> => {
      const env = loadEnvironment(env_id);
      if (!env) {
        return { isError: true, content: [{ type: "text", text: `Environment ${env_id} not found or expired.` }] };
      }

      const files = exportEnvironment(env_id);
      if (!files) {
        return { isError: true, content: [{ type: "text", text: "Environment has no sandboxes to export." }] };
      }

      const output = JSON.stringify({
        env_id,
        intent: env.intent,
        sandbox_count: env.sandboxes.length,
        files,
      }, null, 2);

      return { content: [{ type: "text", text: output }] };
    }
  );

  server.registerTool(
    "clawforge_get_setup_instructions",
    {
      title: "Get Setup Instructions",
      description: `Get step-by-step deployment instructions for an exported environment.

Args:
  - env_id: Environment UUID
  - user_level: "beginner" (plain steps) or "expert" (CLI commands)

Returns: Formatted setup guide.`,
      inputSchema: GetSetupInstructionsSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ env_id, user_level }: { env_id: string; user_level?: string }): Promise<McpToolResponse> => {
      const env = loadEnvironment(env_id);
      if (!env) {
        return { isError: true, content: [{ type: "text", text: `Environment ${env_id} not found or expired.` }] };
      }

      const sandboxNames = env.sandboxes.map(s => s.label.toLowerCase().replace(/\s+/g, "-"));
      const channels = [...new Set(env.sandboxes.flatMap(s => s.channels))];

      if (user_level === "expert") {
        return {
          content: [{
            type: "text",
            text: [
              `# ClawForge Deploy — Expert`,
              ``,
              `## 1. Write exported files to disk`,
              `Use clawforge_export_environment, then write each file to disk:`,
              `  - openclaw.json  →  ~/.openclaw/openclaw.json`,
              ...sandboxNames.map(n => `  - ${n}/  →  ~/openclaw/${n}/`),
              ``,
              `## 2. Install OpenClaw`,
              `curl -fsSL https://openclaw.ai/install.sh | bash`,
              ``,
              `## 3. Start gateway`,
              `openclaw gateway start`,
              ``,
              `## 4. Verify`,
              `openclaw agents list`,
            ].join("\n"),
          }],
        };
      }

      return {
        content: [{
          type: "text",
          text: [
            `# How to activate your AI assistant(s)`,
            ``,
            `You have ${env.sandboxes.length} assistant(s) ready for: ${channels.join(", ")}`,
            ``,
            `1. Ask your assistant (Claude/Cursor) to save the exported files:`,
            `   - openclaw.json  →  ~/.openclaw/openclaw.json`,
            `   - Each agent folder  →  ~/openclaw/{agent-name}/`,
            ``,
            `2. Install OpenClaw (run this in your terminal):`,
            `   curl -fsSL https://openclaw.ai/install.sh | bash`,
            ``,
            `3. Get an Anthropic API key at https://console.anthropic.com`,
            `   Then run: export ANTHROPIC_API_KEY=your_key_here`,
            ``,
            `4. Start your assistants:`,
            `   openclaw gateway start`,
            ``,
            `5. Done! Your assistants are now live on ${channels.join(", ")}.`,
          ].join("\n"),
        }],
      };
    }
  );
}
