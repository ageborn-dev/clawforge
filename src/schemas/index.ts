import { z } from "zod";

export const CreateEnvironmentSchema = {
  intent: z.string(),
  language: z.string().optional(),
  default_model: z.string().optional(),
  gateway_port: z.number().optional(),
  gateway_bind: z.enum(["loopback", "lan", "any"]).optional(),
  heartbeat_interval: z.string().optional(),
  session_scope: z.enum(["per-sender", "per-thread", "global"]).optional(),
  env_vars: z.array(z.string()).optional(),
  channel_models: z.record(z.string(), z.string()).optional(),
};

export const ListEnvironmentsSchema = {};

export const DeleteEnvironmentSchema = {
  env_id: z.string(),
};

const SkillSchema = z.object({
  name: z.string(),
  description: z.string(),
  content: z.string(),
  version: z.string().optional(),
  ref: z.string().optional(),
  tags: z.array(z.string()).optional(),
  requires_env: z.array(z.string()).optional(),
  requires_bins: z.array(z.string()).optional(),
});

const CronSchema = z.object({
  name: z.string(),
  schedule: z.string(),
  task: z.string(),
});

export const AddSandboxSchema = {
  env_id: z.string(),
  label: z.string(),
  domain: z.string(),
  description: z.string(),
  channels: z.array(z.string()).min(1),
  soul: z.string(),
  memory: z.string(),
  heartbeat: z.string(),
  agents_md: z.string(),
  skills: z.array(SkillSchema),
  model: z.string().optional(),
  crons: z.array(CronSchema).optional(),
};

export const UpdateSandboxSchema = {
  env_id: z.string(),
  sandbox_id: z.string(),
  label: z.string(),
  domain: z.string(),
  description: z.string(),
  channels: z.array(z.string()).min(1),
  soul: z.string(),
  memory: z.string(),
  heartbeat: z.string(),
  agents_md: z.string(),
  skills: z.array(SkillSchema),
  model: z.string().optional(),
  crons: z.array(CronSchema).optional(),
};

export const RemoveSandboxSchema = {
  env_id: z.string(),
  sandbox_id: z.string(),
};

export const GetEnvironmentSchema = {
  env_id: z.string(),
  mode: z.string().optional(),
};

export const ValidateEnvironmentSchema = {
  env_id: z.string(),
};

export const ExportEnvironmentSchema = {
  env_id: z.string(),
};

export const GetSetupInstructionsSchema = {
  env_id: z.string(),
  user_level: z.string().optional(),
};

export const ImportEnvironmentSchema = {
  directory_path: z.string(),
  intent: z.string().optional(),
};
