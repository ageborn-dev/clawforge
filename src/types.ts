export type TaskDomain =
  | "messaging"
  | "content_creation"
  | "lead_generation"
  | "customer_support"
  | "data_reporting"
  | "network_monitoring"
  | "ecommerce"
  | "scheduling"
  | "custom";

export type SandboxStatus = "ready" | "error";

export type EnvironmentState = "review" | "ready";

export interface CronEntry {
  name: string;
  schedule: string;
  task: string;
}

export interface SandboxFile {
  name: string;
  content: string;
}

export interface Sandbox {
  id: string;
  label: string;
  domain: TaskDomain;
  description: string;
  channels: string[];
  model?: string;
  crons?: CronEntry[];
  status: SandboxStatus;
  files: SandboxFile[];
}

export interface ClawforgeEnvironment {
  id: string;
  state: EnvironmentState;
  intent: string;
  language: string;
  defaultModel?: string;
  gatewayPort?: number;
  gatewayBind?: string;
  heartbeatInterval?: string;
  sessionScope?: string;
  envVars?: string[];
  channelModels?: Record<string, string>;
  sandboxes: Sandbox[];
  createdAt: string;
  updatedAt: string;
}

export interface McpToolResponse {
  [key: string]: unknown;
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}
