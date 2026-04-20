import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import fs from "fs/promises";
import path from "path";
import { z } from "zod";

import { getSecureAbsolutePath } from "../utils/helper.js";

/**
 * Registers the write local file tool with the MCP server.
 * @param server Server Instance from MCP to register the tool
 */
export const registerWriteFileTool = (server: McpServer) => {
    server.registerTool(
        "write_local_file",
        {
            title: "Write Local File",
            description: "Writes content to a local file given its path and content.",
            inputSchema: {
                filePath: z.string().describe("The absolute path to the local file to write."),
                content: z.string().describe("The content to write to the local file."),
            }
        },
        async ({ filePath, content }) => {
            try {
                const securePath = getSecureAbsolutePath(filePath);

                // Ensure the directory exists before writing the file
                const dirPath = path.dirname(securePath);
                await fs.mkdir(dirPath, { recursive: true });

                await fs.writeFile(securePath, content, "utf-8");
                return {
                    content: [{
                        type: "text",
                        text: `File written successfully to ${securePath}`,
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