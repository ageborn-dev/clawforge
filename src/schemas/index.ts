import { z } from "zod";

const openclawConfigSchema = z.preprocess(
  (val) => {
    if (typeof val === "string") {
      try {
        return JSON.parse(val);
      } catch {
        throw new Error("openclaw_config must be valid JSON");
      }
    }
    return val;
  },
  z.record(z.string(), z.any())
);

export const CreateEnvironmentSchema = {
  intent: z.string(),
  language: z.string().optional(),
};

export const ListEnvironmentsSchema = {};

export const DeleteEnvironmentSchema = {
  env_id: z.string(),
};

export const AddSandboxSchema = {
  env_id: z.string(),
  label: z.string(),
  domain: z.string(),
  description: z.string(),
  channel: z.string(),
  soul: z.string(),
  memory: z.string(),
  heartbeat: z.string(),
  skills: z.array(z.object({ name: z.string(), content: z.string() })),
  openclaw_config: openclawConfigSchema,
};

export const UpdateSandboxSchema = {
  env_id: z.string(),
  sandbox_id: z.string(),
  label: z.string(),
  domain: z.string(),
  description: z.string(),
  channel: z.string(),
  soul: z.string(),
  memory: z.string(),
  heartbeat: z.string(),
  skills: z.array(z.object({ name: z.string(), content: z.string() })),
  openclaw_config: openclawConfigSchema,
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
