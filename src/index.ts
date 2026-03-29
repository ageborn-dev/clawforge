import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { Request, Response } from "express";
import { registerEnvironmentTools } from "./tools/environments.js";
import { registerSandboxTools } from "./tools/sandboxes.js";
import { registerExportTools } from "./tools/export.js";
import { SERVER_NAME, SERVER_VERSION } from "./constants.js";

function createServer(): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  registerEnvironmentTools(server);
  registerSandboxTools(server);
  registerExportTools(server);
  return server;
}

async function runStdio(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("ClawForge MCP server running on stdio\n");
}

async function runHttp(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.post("/mcp", async (req: Request, res: Response) => {
    const server = createServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on("close", () => transport.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok", server: SERVER_NAME, version: SERVER_VERSION });
  });

  const port = parseInt(process.env.PORT || "3456");
  app.listen(port, "127.0.0.1", () => {
    process.stderr.write(`ClawForge MCP server running on http://127.0.0.1:${port}/mcp\n`);
  });
}

if (process.env.TRANSPORT === "http") {
  runHttp().catch(err => { process.stderr.write(`Fatal: ${err}\n`); process.exit(1); });
} else {
  runStdio().catch(err => { process.stderr.write(`Fatal: ${err}\n`); process.exit(1); });
}
