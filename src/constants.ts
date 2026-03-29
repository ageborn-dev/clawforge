import path from "path";
import os from "os";

export const SESSION_DIR = path.join(os.homedir(), ".clawforge", "sessions");
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const SERVER_NAME = "clawforge";
export const SERVER_VERSION = "1.0.0";
