import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerEnvironmentTools } from "./tools/environments.js";
import { registerSandboxTools } from "./tools/sandboxes.js";
import { registerExportTools } from "./tools/export.js";
import { SERVER_NAME, SERVER_VERSION } from "./constants.js";

const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
registerEnvironmentTools(server);
registerSandboxTools(server);
registerExportTools(server);

const transport = new StdioServerTransport();
server.connect(transport).catch(err => {
  process.stderr.write(`Fatal: ${err}\n`);
  process.exit(1);
});
