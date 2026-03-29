import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  CreateEnvironmentSchema,
  ListEnvironmentsSchema,
  DeleteEnvironmentSchema,
  ImportEnvironmentSchema,
} from "../schemas/index.js";
import { createEnvironment, importEnvironmentFromDisk } from "../services/builder.js";
import { listEnvironments, deleteEnvironment } from "../services/storage.js";
import { McpToolResponse } from "../types.js";
import { SESSION_TTL_MS } from "../constants.js";

export function registerEnvironmentTools(server: McpServer): void {
  server.registerTool(
    "clawforge_create_environment",
    {
      title: "Create Environment",
      description: `Create a new empty ClawForge environment session.
Call this first, then use clawforge_add_sandbox to add sandboxed tasks to it.
This tool only creates the session container — it does not generate any files.

Args:
  - intent (string): What the user wants to automate
  - language (string): Language for content (default: English)
  - default_model (string, optional): Default AI model for all agents (e.g. "claude-4-6-sonnet", "gpt-5.1")
  - gateway_port (number, optional): Gateway port (default: 18789)
  - gateway_bind (string, optional): Network bind — "loopback" (default), "lan", or "any"
  - heartbeat_interval (string, optional): Default heartbeat polling interval (default: "30m")
  - session_scope (string, optional): Session isolation — "per-sender" (default), "per-thread", or "global"
  - env_vars (string[], optional): Required environment variable names to declare in openclaw.json env section
  - channel_models (object, optional): Per-channel model overrides, e.g. {"whatsapp": "gpt-5.1"}

Returns: env_id to use in subsequent calls.`,
      inputSchema: CreateEnvironmentSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (params: {
      intent: string;
      language?: string;
      default_model?: string;
      gateway_port?: number;
      gateway_bind?: string;
      heartbeat_interval?: string;
      session_scope?: string;
      env_vars?: string[];
      channel_models?: Record<string, string>;
    }): Promise<McpToolResponse> => {
      const env = createEnvironment(
        params.intent,
        params.language || "English",
        params.default_model,
        params.gateway_port,
        params.gateway_bind,
        params.heartbeat_interval,
        params.session_scope,
        params.env_vars,
        params.channel_models
      );
      return {
        content: [{
          type: "text",
          text: [
            `✅ Environment created`,
            ``,
            `env_id: ${env.id}`,
            `Intent: ${env.intent}`,
            `Language: ${env.language}`,
            ``,
            `Next: use clawforge_add_sandbox to add sandboxed tasks.`,
            `Each sandbox needs: label, domain, channels, soul, memory, heartbeat, agents_md, skills.`,
            `Optional per-sandbox: model (override), crons (precise scheduled tasks).`,
          ].join("\n"),
        }],
      };
    }
  );

  server.registerTool(
    "clawforge_list_environments",
    {
      title: "List Environments",
      description: `List all active ClawForge environments on this machine. Environments expire 24 hours after last update.

Returns: List of environments with IDs, states, intents, sandbox counts, and time remaining.`,
      inputSchema: ListEnvironmentsSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (): Promise<McpToolResponse> => {
      const envs = listEnvironments();
      if (envs.length === 0) {
        return { content: [{ type: "text", text: "No active environments. Use clawforge_create_environment to start." }] };
      }
      const lines = envs.map(e => {
        const expiresInMs = SESSION_TTL_MS - (Date.now() - new Date(e.updatedAt).getTime());
        const expiresInHours = Math.max(0, Math.floor(expiresInMs / (1000 * 60 * 60)));
        const expiresInMins = Math.max(0, Math.floor((expiresInMs % (1000 * 60 * 60)) / (1000 * 60)));
        const expiryLabel = expiresInMs <= 0
          ? "⚠️ expiring soon"
          : expiresInHours < 2
            ? `⚠️ expires in ${expiresInHours}h ${expiresInMins}m`
            : `expires in ${expiresInHours}h ${expiresInMins}m`;
        return `• [${e.state}] ${e.id}\n  Intent: ${e.intent}\n  Sandboxes: ${e.sandboxes.length}\n  Updated: ${new Date(e.updatedAt).toLocaleString()}\n  ${expiryLabel}`;
      });
      return { content: [{ type: "text", text: `Active environments (${envs.length}):\n\n${lines.join("\n\n")}` }] };
    }
  );

  server.registerTool(
    "clawforge_delete_environment",
    {
      title: "Delete Environment",
      description: `Permanently delete an environment and all its sandboxes. Cannot be undone.

Args:
  - env_id (string): Environment UUID to delete`,
      inputSchema: DeleteEnvironmentSchema,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    async ({ env_id }: { env_id: string }): Promise<McpToolResponse> => {
      deleteEnvironment(env_id);
      return { content: [{ type: "text", text: `Environment ${env_id} deleted.` }] };
    }
  );

  server.registerTool(
    "clawforge_import_environment",
    {
      title: "Import Environment",
      description: `Import an existing on-disk OpenClaw directory into a new ClawForge session.
Scans the directory for agent workspace folders, each containing SOUL.md, MEMORY.md, HEARTBEAT.md,
AGENTS.md, and a skills/ subdirectory. Also reads the root openclaw.json for model overrides,
crons, and channel-to-agent bindings to recover full channel assignments per sandbox.
Use this to surgically update an already deployed OpenClaw project via ClawForge.

Args:
  - directory_path (string): Absolute path to the OpenClaw workspaces root directory (e.g. ~/openclaw/)
  - intent (string, optional): Description of what this environment does

Returns: env_id of the newly created session.`,
      inputSchema: ImportEnvironmentSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async ({ directory_path, intent }: { directory_path: string; intent?: string }): Promise<McpToolResponse> => {
      const env = importEnvironmentFromDisk(directory_path, intent);
      if (!env) {
        return {
          isError: true,
          content: [{ type: "text", text: `Directory not found: ${directory_path}` }],
        };
      }
      return {
        content: [{
          type: "text",
          text: [
            `✅ Environment imported`,
            ``,
            `env_id: ${env.id}`,
            `Sandboxes imported: ${env.sandboxes.length}`,
            env.sandboxes.map(s => `  - ${s.label} (channels: ${s.channels.join(", ")}, ${s.files.length} files)`).join("\n"),
            ``,
            `Use clawforge_list_sandboxes or clawforge_update_sandbox to modify sandboxes.`,
          ].join("\n"),
        }],
      };
    }
  );
}
