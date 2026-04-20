import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import fs from "fs/promises";
import { z } from "zod";

import { getSecureAbsolutePath } from "../utils/helper.js";

/**
 * Registers the read local file tool with the MCP server.
 * @param server Server Instance from MCP to register the tool
 */
export const registerReadFileTool = (server: McpServer) => {
    server.registerTool(
        "read_local_file",
        {
            title: "Read Local File",
            description: "Reads the content of a local file given its path.",
            inputSchema: {
                path: z.string().describe("The absolute path to the local file to read."),
            }
        },
        async ({ path }) => {
            try {
                const securePath = getSecureAbsolutePath(path);
                const fileContent = await fs.readFile(securePath, "utf8");
                return {
                    content: [{
                        type: "text",
                        text: fileContent,
                    }]
                }
            }
            catch(error: any) {
                return {
                    content: [{
                        type: "text",
                        text: `Error: ${error.message}`,
                    }]
                }
            }
        }
    )
}