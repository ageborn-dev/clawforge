import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  AddSandboxSchema,
  UpdateSandboxSchema,
  RemoveSandboxSchema,
  GetEnvironmentSchema,
} from "../schemas/index.js";
import {
  addSandboxToEnvironment,
  updateSandboxInEnvironment,
  removeSandboxFromEnvironment,
  SkillInput,
} from "../services/builder.js";
import { loadEnvironment } from "../services/storage.js";
import { McpToolResponse, TaskDomain, CronEntry } from "../types.js";

interface SandboxParams {
  env_id: string;
  label: string;
  domain: string;
  description: string;
  channels: string[];
  soul: string;
  memory: string;
  heartbeat: string;
  agents_md: string;
  skills: SkillInput[];
  model?: string;
  crons?: CronEntry[];
}

export function registerSandboxTools(server: McpServer): void {
  server.registerTool(
    "clawforge_add_sandbox",
    {
      title: "Add Sandbox",
      description: `Add a fully isolated agent sandbox to an existing environment.
Each sandbox is an independent agent with its own workspace — no context collision between them.
If the user's goal has N distinct automation tasks, call this tool N times (once per task).
Each agent can listen on multiple channels simultaneously.

Args:
  - env_id: Environment UUID
  - label: Short name, e.g. "WhatsApp Sales Agent"
  - domain: Task domain (messaging, content_creation, lead_generation, customer_support, data_reporting, network_monitoring, ecommerce, scheduling, custom)
  - description: What this sandbox does
  - channels: Array of channels this agent listens on (e.g. ["whatsapp", "telegram"]). At least one required.
  - soul: Full SOUL.md content (agent identity, personality, rules)
  - memory: Full MEMORY.md content (persistent context stubs)
  - heartbeat: Full HEARTBEAT.md content (natural language periodic tasks, e.g. "Every 30 minutes: check inbox")
  - agents_md: Full AGENTS.md content (workflow instructions specific to this agent)
  - skills: Array of skill objects — each with name, description, content, and optional version, ref, tags, requires_env, requires_bins
  - model: Optional model override for this agent (e.g. "gpt-4o"). Omit to use gateway default.
  - crons: Optional precise scheduled tasks [{name, schedule (5-field cron), task (prompt)}]

Returns: sandbox_id and confirmation.`,
      inputSchema: AddSandboxSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (params: SandboxParams): Promise<McpToolResponse> => {
      const sandbox = addSandboxToEnvironment(params.env_id, {
        label: params.label,
        domain: params.domain as TaskDomain,
        description: params.description,
        channels: params.channels,
        soul: params.soul,
        memory: params.memory,
        heartbeat: params.heartbeat,
        agents_md: params.agents_md,
        skills: params.skills,
        model: params.model,
        crons: params.crons,
      });

      if (!sandbox) {
        return {
          isError: true,
          content: [{ type: "text", text: `Environment ${params.env_id} not found or expired.` }],
        };
      }

      const fileNames = sandbox.files.map(f => `  - ${f.name}`).join("\n");
      return {
        content: [{
          type: "text",
          text: [
            `✅ Sandbox added`,
            ``,
            `sandbox_id: ${sandbox.id}`,
            `Label: ${sandbox.label}`,
            `Domain: ${sandbox.domain}`,
            `Channels: ${sandbox.channels.join(", ")}`,
            `Files:`,
            fileNames,
          ].join("\n"),
        }],
      };
    }
  );

  server.registerTool(
    "clawforge_update_sandbox",
    {
      title: "Update Sandbox",
      description: `Replace all files in an existing sandbox with new generated content.
Use this when the user wants to change something in a specific sandbox.
Only this sandbox is affected — all others remain untouched.

Args:
  - env_id: Environment UUID
  - sandbox_id: Sandbox UUID (from clawforge_list_sandboxes)
  - All same file content fields as clawforge_add_sandbox

Returns: Updated sandbox confirmation.`,
      inputSchema: UpdateSandboxSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (params: SandboxParams & { sandbox_id: string }): Promise<McpToolResponse> => {
      const updated = updateSandboxInEnvironment(params.env_id, params.sandbox_id, {
        label: params.label,
        domain: params.domain as TaskDomain,
        description: params.description,
        channels: params.channels,
        soul: params.soul,
        memory: params.memory,
        heartbeat: params.heartbeat,
        agents_md: params.agents_md,
        skills: params.skills,
        model: params.model,
        crons: params.crons,
      });

      if (!updated) {
        return {
          isError: true,
          content: [{ type: "text", text: `Environment or sandbox not found.` }],
        };
      }

      return {
        content: [{ type: "text", text: `✅ Sandbox "${updated.label}" updated successfully.` }],
      };
    }
  );

  server.registerTool(
    "clawforge_remove_sandbox",
    {
      title: "Remove Sandbox",
      description: `Remove a specific sandbox from an environment. All other sandboxes are unaffected.

Args:
  - env_id: Environment UUID
  - sandbox_id: Sandbox UUID to remove

Returns: Confirmation.`,
      inputSchema: RemoveSandboxSchema,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    async ({ env_id, sandbox_id }: { env_id: string; sandbox_id: string }): Promise<McpToolResponse> => {
      const ok = removeSandboxFromEnvironment(env_id, sandbox_id);
      if (!ok) {
        return {
          isError: true,
          content: [{ type: "text", text: `Sandbox ${sandbox_id} not found in environment ${env_id}.` }],
        };
      }
      return { content: [{ type: "text", text: `✅ Sandbox ${sandbox_id} removed.` }] };
    }
  );

  server.registerTool(
    "clawforge_list_sandboxes",
    {
      title: "List Sandboxes",
      description: `List all sandboxes in an environment with their IDs, domains, channels, and file lists.
Use simple mode for an overview, expert mode to see raw file contents.

Args:
  - env_id: Environment UUID
  - mode: "simple" (default) or "expert"

Returns: Sandbox list with IDs needed for update/remove operations.`,
      inputSchema: GetEnvironmentSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ env_id, mode }: { env_id: string; mode?: string }): Promise<McpToolResponse> => {
      const env = loadEnvironment(env_id);
      if (!env) {
        return { isError: true, content: [{ type: "text", text: `Environment ${env_id} not found or expired.` }] };
      }

      if (env.sandboxes.length === 0) {
        return { content: [{ type: "text", text: "No sandboxes in this environment yet." }] };
      }

      const lines: string[] = [`Sandboxes in ${env_id} (${env.sandboxes.length}):`, ``];

      for (const s of env.sandboxes) {
        lines.push(`━━━ ${s.label}`);
        lines.push(`  sandbox_id: ${s.id}`);
        lines.push(`  domain: ${s.domain} | channels: ${s.channels.join(", ")}`);
        lines.push(`  description: ${s.description}`);

        if (mode === "expert") {
          lines.push(`  files:`);
          for (const f of s.files) {
            lines.push(`  ### ${f.name}`);
            lines.push(f.content);
          }
        } else {
          lines.push(`  files: ${s.files.map(f => f.name).join(", ")}`);
        }
        lines.push(``);
      }

      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );
}
