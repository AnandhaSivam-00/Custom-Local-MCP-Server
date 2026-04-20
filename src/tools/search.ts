import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import { basename } from "path";
import { z } from "zod";

import { ALLOWED_DIR, getSecureAbsolutePath, walkDirectory } from "../utils/helper.js";

/**
 * This function recursively walks through a directory and its subdirectories to find files that match the search term in their names.
 * @param dirPath Absoulte path to the directory
 * @param searchTerm The files needs to be search using the search term
 * @returns Returns all the matching file names as a array od strings
 */
async function searchFiles(dirPath: string, searchTerm: string): Promise<string[]> {
    const matches: string[] = [];
    const search = searchTerm.toLowerCase();

    for await (const filePath of walkDirectory(dirPath)) {
        const fileName = basename(filePath).toLowerCase();

        if(fileName.includes(search)) {
            matches.push(filePath);
        }
    }

    return matches;
}

/**
 * Registers the search local files tool with the MCP server.
 * @param server Server Instance from MCP to register the tool
 */
export const registerSearchTool = (server: McpServer) => {
    server.registerTool(
        "search_local_files",
        {
            title: "Search Local Files",
            description: "Searches for files in a local directory that match a given search term.",
            inputSchema: {
                dirPath: z.string().optional().describe(`The directory to search in. Defaults to the workspace root: ${ALLOWED_DIR}`),
                searchTerm: z.string().describe("The search term to look for in file names."),
            }
        },
        async ({ dirPath, searchTerm }) => {
            try {
                const resolvedPath = dirPath ? getSecureAbsolutePath(dirPath) : ALLOWED_DIR;
                const securePath = getSecureAbsolutePath(resolvedPath);
                const entries = await searchFiles(securePath, searchTerm);
                
                return {
                    content: [{
                        type: "text",
                        text: entries.length > 0 
                            ? `Found ${entries.length} matching files:\n${entries.join("\n")}`
                            : "No matching files found.",
                    }]
                }
            } 
            catch(error: any) {
                return {
                    isError: true,
                    content: [{ 
                        type: "text", 
                        text: `Error: ${error.message}` 
                    }],
                };
            }
        }
    )
}
