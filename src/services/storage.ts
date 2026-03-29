import fs from "fs";
import path from "path";
import { ClawforgeEnvironment } from "../types.js";
import { SESSION_DIR, SESSION_TTL_MS } from "../constants.js";

function ensureDir(): void {
  if (!fs.existsSync(SESSION_DIR)) {
    fs.mkdirSync(SESSION_DIR, { recursive: true });
  }
}

function sessionPath(envId: string): string {
  return path.join(SESSION_DIR, `${envId}.json`);
}

export function saveEnvironment(env: ClawforgeEnvironment): void {
  ensureDir();
  fs.writeFileSync(sessionPath(env.id), JSON.stringify(env, null, 2), "utf8");
}

export function loadEnvironment(envId: string): ClawforgeEnvironment | null {
  const p = sessionPath(envId);
  if (!fs.existsSync(p)) return null;
  const env: ClawforgeEnvironment = JSON.parse(fs.readFileSync(p, "utf8"));
  if (Date.now() - new Date(env.updatedAt).getTime() > SESSION_TTL_MS) {
    fs.unlinkSync(p);
    return null;
  }
  return env;
}

export function deleteEnvironment(envId: string): void {
  const p = sessionPath(envId);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

export function listEnvironments(): ClawforgeEnvironment[] {
  ensureDir();
  const envs: ClawforgeEnvironment[] = [];
  for (const file of fs.readdirSync(SESSION_DIR).filter(f => f.endsWith(".json"))) {
    const env: ClawforgeEnvironment = JSON.parse(
      fs.readFileSync(path.join(SESSION_DIR, file), "utf8")
    );
    if (Date.now() - new Date(env.updatedAt).getTime() > SESSION_TTL_MS) {
      fs.unlinkSync(path.join(SESSION_DIR, file));
      continue;
    }
    envs.push(env);
  }
  return envs.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}
