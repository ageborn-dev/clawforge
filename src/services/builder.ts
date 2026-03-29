import fs from "fs";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import {
  ClawforgeEnvironment,
  CronEntry,
  Sandbox,
  SandboxFile,
  TaskDomain,
} from "../types.js";
import { saveEnvironment, loadEnvironment } from "./storage.js";

export interface SkillInput {
  name: string;
  description: string;
  content: string;
  version?: string;
  ref?: string;
  tags?: string[];
  requires_env?: string[];
  requires_bins?: string[];
}

export interface SandboxInput {
  label: string;
  domain: TaskDomain;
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

function buildSkillFrontmatter(skill: SkillInput): string {
  const lines: string[] = [
    "---",
    `name: ${skill.name}`,
    `description: ${skill.description}`,
    `version: ${skill.version ?? "1.0.0"}`,
  ];
  if (skill.ref) lines.push(`extends: ${skill.ref}`);
  if (skill.tags && skill.tags.length > 0) {
    lines.push(`tags: [${skill.tags.join(", ")}]`);
  }
  const hasEnv = skill.requires_env && skill.requires_env.length > 0;
  const hasBins = skill.requires_bins && skill.requires_bins.length > 0;
  if (hasEnv || hasBins) {
    lines.push("metadata:");
    lines.push("  openclaw:");
    lines.push("    requires:");
    if (hasEnv) lines.push(`      env: [${skill.requires_env!.join(", ")}]`);
    if (hasBins) lines.push(`      bins: [${skill.requires_bins!.join(", ")}]`);
  }
  lines.push("---");
  return lines.join("\n");
}

function assembleSandboxFiles(input: SandboxInput): SandboxFile[] {
  const files: SandboxFile[] = [
    { name: "SOUL.md", content: input.soul },
    { name: "MEMORY.md", content: input.memory },
    { name: "HEARTBEAT.md", content: input.heartbeat },
    { name: "AGENTS.md", content: input.agents_md },
  ];
  for (const skill of input.skills) {
    const safeName = skill.name.replace(/[^a-zA-Z0-9_\-]/g, "_");
    const frontmatter = buildSkillFrontmatter({ ...skill, name: safeName });
    files.push({
      name: `skills/${safeName}/SKILL.md`,
      content: `${frontmatter}\n\n${skill.content}`,
    });
  }
  return files;
}

export function createEnvironment(
  intent: string,
  language: string,
  defaultModel?: string,
  gatewayPort?: number,
  gatewayBind?: string,
  heartbeatInterval?: string,
  sessionScope?: string,
  envVars?: string[],
  channelModels?: Record<string, string>
): ClawforgeEnvironment {
  const env: ClawforgeEnvironment = {
    id: uuidv4(),
    state: "review",
    intent,
    language,
    defaultModel,
    gatewayPort,
    gatewayBind,
    heartbeatInterval,
    sessionScope,
    envVars,
    channelModels,
    sandboxes: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  saveEnvironment(env);
  return env;
}

export function addSandboxToEnvironment(envId: string, input: SandboxInput): Sandbox | null {
  const env = loadEnvironment(envId);
  if (!env) return null;

  const sandbox: Sandbox = {
    id: uuidv4(),
    label: input.label,
    domain: input.domain,
    description: input.description,
    channels: input.channels,
    model: input.model,
    crons: input.crons,
    status: "ready",
    files: assembleSandboxFiles(input),
  };

  env.sandboxes.push(sandbox);
  env.updatedAt = new Date().toISOString();
  saveEnvironment(env);
  return sandbox;
}

export function updateSandboxInEnvironment(envId: string, sandboxId: string, input: SandboxInput): Sandbox | null {
  const env = loadEnvironment(envId);
  if (!env) return null;

  const idx = env.sandboxes.findIndex(s => s.id === sandboxId);
  if (idx === -1) return null;

  const updated: Sandbox = {
    id: sandboxId,
    label: input.label,
    domain: input.domain,
    description: input.description,
    channels: input.channels,
    model: input.model,
    crons: input.crons,
    status: "ready",
    files: assembleSandboxFiles(input),
  };

  env.sandboxes[idx] = updated;
  env.updatedAt = new Date().toISOString();
  saveEnvironment(env);
  return updated;
}

export function removeSandboxFromEnvironment(envId: string, sandboxId: string): boolean {
  const env = loadEnvironment(envId);
  if (!env) return false;

  const before = env.sandboxes.length;
  env.sandboxes = env.sandboxes.filter(s => s.id !== sandboxId);
  if (env.sandboxes.length === before) return false;

  env.updatedAt = new Date().toISOString();
  saveEnvironment(env);
  return true;
}

const CHANNEL_DM_POLICIES: Record<string, string> = {
  whatsapp: "pairing",
  telegram: "open",
  discord: "open",
  slack: "open",
  imessage: "pairing",
};

export function buildGatewayConfig(env: ClawforgeEnvironment): string {
  const channelAgents: Record<string, string[]> = {};
  for (const s of env.sandboxes) {
    const agentKey = s.label.toLowerCase().replace(/\s+/g, "-");
    for (const ch of s.channels) {
      const chLower = ch.toLowerCase();
      if (chLower === "internal") continue;
      if (!channelAgents[chLower]) channelAgents[chLower] = [];
      channelAgents[chLower].push(agentKey);
    }
  }

  const channels: Record<string, unknown> = {};
  for (const [ch, agents] of Object.entries(channelAgents)) {
    const entry: Record<string, unknown> = { enabled: true };
    if (CHANNEL_DM_POLICIES[ch]) entry.dmPolicy = CHANNEL_DM_POLICIES[ch];
    if (agents.length > 0) entry.agents = agents;
    if (env.channelModels?.[ch]) entry.model = env.channelModels[ch];
    channels[ch] = entry;
  }

  const agentDefaults: Record<string, unknown> = {
    sandbox: "docker",
    heartbeat: { every: env.heartbeatInterval ?? "30m" },
  };
  if (env.defaultModel) agentDefaults.model = env.defaultModel;

  const overrides: Record<string, unknown> = {};
  for (const s of env.sandboxes) {
    if (s.model) {
      const key = s.label.toLowerCase().replace(/\s+/g, "-");
      overrides[key] = { model: s.model };
    }
  }

  const crons: Record<string, unknown> = {};
  for (const s of env.sandboxes) {
    if (!s.crons || s.crons.length === 0) continue;
    const workspace = s.label.toLowerCase().replace(/\s+/g, "-");
    for (const c of s.crons) {
      const safeName = c.name.replace(/[^a-zA-Z0-9_\-]/g, "_");
      crons[safeName] = { schedule: c.schedule, workspace, prompt: c.task };
    }
  }

  const envSection: Record<string, string> = {};
  if (env.envVars) {
    for (const key of env.envVars) {
      envSection[key] = "";
    }
  }

  const config: Record<string, unknown> = {
    gateway: { port: env.gatewayPort ?? 18789, bind: env.gatewayBind ?? "loopback" },
    agents: {
      defaults: agentDefaults,
      ...(Object.keys(overrides).length > 0 ? { overrides } : {}),
    },
    channels,
    session: { scope: env.sessionScope ?? "per-sender" },
    tools: { sandboxing: true, webSearch: true },
    ...(Object.keys(crons).length > 0 ? { crons } : {}),
    env: envSection,
  };

  if (env.defaultModel) {
    config.models = { primaryModel: env.defaultModel };
  }

  return JSON.stringify(config, null, 2);
}

export function buildSetupReadme(env: ClawforgeEnvironment): string {
  const lines: string[] = [
    `# ClawForge Deployment — ${env.intent}`,
    ``,
    `Generated: ${new Date().toISOString()}`,
    ``,
    `## Agents`,
    ``,
  ];
  for (const s of env.sandboxes) {
    const key = s.label.toLowerCase().replace(/\s+/g, "-");
    lines.push(`### ${s.label}`);
    lines.push(`- **Workspace:** \`~/openclaw/${key}/\``);
    lines.push(`- **Channels:** ${s.channels.join(", ")}`);
    lines.push(`- **Domain:** ${s.domain}`);
    lines.push(`- **Description:** ${s.description}`);
    if (s.model) lines.push(`- **Model override:** ${s.model}`);
    if (s.crons && s.crons.length > 0) {
      lines.push(`- **Scheduled tasks:**`);
      for (const c of s.crons) {
        lines.push(`  - \`${c.schedule}\` — ${c.task}`);
      }
    }
    lines.push(``);
  }
  lines.push(`## Deployment`);
  lines.push(``);
  lines.push(`1. Copy \`openclaw.json\` to \`~/.openclaw/openclaw.json\``);
  lines.push(`2. Copy each agent folder to \`~/openclaw/{agent-name}/\``);
  lines.push(`3. Run \`openclaw gateway start\``);
  return lines.join("\n");
}

export function validateEnvironment(envId: string): string[] {
  const env = loadEnvironment(envId);
  if (!env) return ["Environment not found or expired"];

  const issues: string[] = [];
  if (env.sandboxes.length === 0) issues.push("Environment has no sandboxes");

  for (const s of env.sandboxes) {
    const names = s.files.map(f => f.name);
    for (const req of ["SOUL.md", "MEMORY.md", "HEARTBEAT.md", "AGENTS.md"]) {
      if (!names.includes(req)) issues.push(`Sandbox "${s.label}": missing ${req}`);
    }
    if (s.status === "error") issues.push(`Sandbox "${s.label}": status is error`);

    const hbFile = s.files.find(f => f.name === "HEARTBEAT.md");
    if (hbFile && hbFile.content.trim().length === 0) {
      issues.push(`Sandbox "${s.label}": HEARTBEAT.md is empty`);
    }

    if (s.crons) {
      const CRON_FIELD_RE = /^[\*\d\/,\-]+$/;
      for (const c of s.crons) {
        const fields = c.schedule.trim().split(/\s+/);
        if (fields.length !== 5 || !fields.every(f => CRON_FIELD_RE.test(f))) {
          issues.push(`Sandbox "${s.label}": invalid cron schedule "${c.schedule}" in cron entry "${c.name}"`);
        }
      }
    }
  }

  return issues;
}

const SECRET_KEY_RE = /key|token|secret|password|api/i;

function extractSecretsFromConfig(
  obj: Record<string, unknown>,
  prefix: string
): { envVars: Record<string, string>; sanitized: Record<string, unknown> } {
  const envVars: Record<string, string> = {};
  const sanitized: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(obj)) {
    const varName = `${prefix}_${k.toUpperCase()}`;
    if (typeof v === "string" && v.length > 0 && SECRET_KEY_RE.test(k) && !v.startsWith("process.env")) {
      envVars[varName] = v;
      sanitized[k] = `process.env.${varName}`;
    } else if (typeof v === "object" && v !== null && !Array.isArray(v)) {
      const nested = extractSecretsFromConfig(v as Record<string, unknown>, varName);
      Object.assign(envVars, nested.envVars);
      sanitized[k] = nested.sanitized;
    } else {
      sanitized[k] = v;
    }
  }

  return { envVars, sanitized };
}

export function exportEnvironment(envId: string): Record<string, string> | null {
  const env = loadEnvironment(envId);
  if (!env || env.sandboxes.length === 0) return null;

  const allEnvVars: Record<string, string> = {};
  const gatewayConfigRaw = JSON.parse(buildGatewayConfig(env)) as Record<string, unknown>;
  const { envVars: gwEnvVars, sanitized: sanitizedConfig } = extractSecretsFromConfig(
    (gatewayConfigRaw.env ?? {}) as Record<string, unknown>,
    "OPENCLAW"
  );
  Object.assign(allEnvVars, gwEnvVars);
  gatewayConfigRaw.env = sanitizedConfig;

  const files: Record<string, string> = {
    "openclaw.json": JSON.stringify(gatewayConfigRaw, null, 2),
    "README.md": buildSetupReadme(env),
  };

  for (const sandbox of env.sandboxes) {
    const key = sandbox.label.toLowerCase().replace(/\s+/g, "-");
    for (const file of sandbox.files) {
      files[`${key}/${file.name}`] = file.content;
    }
  }

  if (Object.keys(allEnvVars).length > 0) {
    files[".env.template"] = Object.keys(allEnvVars).map(k => `${k}=`).join("\n") + "\n";
  }

  return files;
}

export function importEnvironmentFromDisk(dirPath: string, intent?: string): ClawforgeEnvironment | null {
  if (!fs.existsSync(dirPath)) return null;

  let defaultModel: string | undefined;
  const gwPath = path.join(dirPath, "openclaw.json");
  const agentOverrides: Record<string, { model?: string }> = {};
  const agentCrons: Record<string, CronEntry[]> = {};
  const agentChannels: Record<string, string[]> = {};

  if (fs.existsSync(gwPath)) {
    try {
      const gw = JSON.parse(fs.readFileSync(gwPath, "utf8")) as Record<string, unknown>;
      const agents = gw.agents as Record<string, unknown> | undefined;
      if (agents) {
        const defaults = agents.defaults as Record<string, unknown> | undefined;
        if (defaults?.model) defaultModel = defaults.model as string;
        const overrides = agents.overrides as Record<string, Record<string, unknown>> | undefined;
        if (overrides) {
          for (const [name, cfg] of Object.entries(overrides)) {
            agentOverrides[name] = { model: cfg.model as string | undefined };
          }
        }
      }
      const crons = gw.crons as Record<string, { schedule: string; workspace: string; prompt: string }> | undefined;
      if (crons) {
        for (const [name, c] of Object.entries(crons)) {
          if (!agentCrons[c.workspace]) agentCrons[c.workspace] = [];
          agentCrons[c.workspace].push({ name, schedule: c.schedule, task: c.prompt });
        }
      }
      const channelsConfig = gw.channels as Record<string, { agents?: string[] }> | undefined;
      if (channelsConfig) {
        for (const [chName, chCfg] of Object.entries(channelsConfig)) {
          if (chCfg.agents) {
            for (const agentName of chCfg.agents) {
              if (!agentChannels[agentName]) agentChannels[agentName] = [];
              agentChannels[agentName].push(chName);
            }
          }
        }
      }
    } catch { /* ignore parse errors */ }
  }

  const sandboxes: Sandbox[] = [];

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const sandboxDir = path.join(dirPath, entry.name);
    const files: SandboxFile[] = [];

    for (const fname of ["SOUL.md", "MEMORY.md", "HEARTBEAT.md", "AGENTS.md"]) {
      const fpath = path.join(sandboxDir, fname);
      if (fs.existsSync(fpath)) {
        files.push({ name: fname, content: fs.readFileSync(fpath, "utf8") });
      }
    }

    const skillsDir = path.join(sandboxDir, "skills");
    if (fs.existsSync(skillsDir)) {
      for (const skillEntry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
        if (!skillEntry.isDirectory()) continue;
        const skillFile = path.join(skillsDir, skillEntry.name, "SKILL.md");
        if (fs.existsSync(skillFile)) {
          files.push({ name: `skills/${skillEntry.name}/SKILL.md`, content: fs.readFileSync(skillFile, "utf8") });
        }
      }
    }

    if (files.length === 0) continue;

    const override = agentOverrides[entry.name];
    const recoveredChannels = agentChannels[entry.name] ?? ["unknown"];
    sandboxes.push({
      id: uuidv4(),
      label: entry.name,
      domain: "custom",
      description: `Imported from ${entry.name}`,
      channels: recoveredChannels,
      model: override?.model,
      crons: agentCrons[entry.name],
      status: "ready",
      files,
    });
  }

  const env: ClawforgeEnvironment = {
    id: uuidv4(),
    state: "review",
    intent: intent ?? `Imported from ${dirPath}`,
    language: "English",
    defaultModel,
    sandboxes,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  saveEnvironment(env);
  return env;
}
