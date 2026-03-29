import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  CreateEnvironmentSchema,
  ListEnvironmentsSchema,
  DeleteEnvironmentSchema,
} from "../schemas/index.js";
import { createEnvironment } from "../services/builder.js";
import { listEnvironments, deleteEnvironment } from "../services/storage.js";
import { McpToolResponse } from "../types.js";

export function registerEnvironmentTools(server: McpServer): void {
  server.registerTool(
    "clawforge_create_environment",
    {
      title: "Create Environment",
      description: `Create a new empty ClawForge environment session.
Call this first, then use clawforge_add_sandbox to add sandboxed tasks to it.
YOU (the AI assistant) generate the content for each sandbox based on the user's intent.
This tool only creates the session container — it does not generate any files.

Args:
  - intent (string): What the user wants to automate
  - language (string): Language for content (default: English)

Returns: env_id to use in subsequent calls.`,
      inputSchema: CreateEnvironmentSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ intent, language }: { intent: string; language?: string }): Promise<McpToolResponse> => {
      const env = createEnvironment(intent, language || "English");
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
            `Each sandbox needs: label, domain, channel, soul, memory, heartbeat, skills, openclaw_config.`,
            `YOU generate this content based on the user's intent.`,
          ].join("\n"),
        }],
      };
    }
  );

  server.registerTool(
    "clawforge_list_environments",
    {
      title: "List Environments",
      description: `List all active ClawForge environments on this machine. Environments expire after 24 hours.

Returns: List of environments with IDs, states, intents, and sandbox counts.`,
      inputSchema: ListEnvironmentsSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (): Promise<McpToolResponse> => {
      const envs = listEnvironments();
      if (envs.length === 0) {
        return { content: [{ type: "text", text: "No active environments. Use clawforge_create_environment to start." }] };
      }
      const lines = envs.map(e =>
        `• [${e.state}] ${e.id}\n  Intent: ${e.intent}\n  Sandboxes: ${e.sandboxes.length}\n  Created: ${new Date(e.createdAt).toLocaleString()}`
      );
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
}
