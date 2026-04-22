import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import fs from 'fs/promises';
import dotenv from 'dotenv';
dotenv.config();

import { registerSearchTool } from './tools/search.js';
import { registerReadFileTool } from './tools/read-file.js';
import { registerWriteFileTool } from './tools/write-file.js';
import { registerWokspaceResource } from './resources/workspace.js';
import { registerPrompts } from './prompts/wizards.js';

import { ALLOWED_DIR } from './utils/helper.js';

const server = new McpServer({
    name: "local-file-system-server",
    description: "A custom CLI tool that uses MCP to interact with Local files.",
    version: "1.0.0",
}); 


// Tools registeration for the discovery and execution.
registerSearchTool(server);
registerReadFileTool(server);
registerWriteFileTool(server);

// Resources and Prompt registeration for the discovery and execution.
registerWokspaceResource(server);
registerPrompts(server);


async function runServer() {
    // Ensuring that the workspace is exists before starting the server
    await fs.mkdir(ALLOWED_DIR, { recursive: true });

    const transport = new StdioServerTransport();
    await server.connect(transport);

    console.error("MCP Custom CLI Server for local files is running. Waiting for requests...");
    console.error(`Workspace is restricted to ${ALLOWED_DIR}`)
    // Must use the console.error for logging in MCP CLI tools to ensure the logs are visible in the terminal where the server is running, 
    // as console.log may not always be captured depending on the environment and configuration.
}

// Graceful shutdown on process termination signals
process.on('SIGINT', async() => {
    console.error("Shutting down MCP Custom CLI Server...");
    process.exit(0);
})

runServer().catch((error) => {
    console.error("Error while starting MCP Custom CLI Server:", error);
    process.exit(1);
});