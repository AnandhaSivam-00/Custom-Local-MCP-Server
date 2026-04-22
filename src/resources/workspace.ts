import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import path from "path";
import fs from "fs/promises";
import { ALLOWED_DIR, getMimeType, getSecureAbsolutePath, walkDirectory } from "../utils/helper.js";

export const registerWokspaceResource = (server: McpServer) => {
    server.registerResource(
        "workspace-files",
        "docs://workspace", // base URI
        {
            title: "Workspace Files",
            description: "All the files that are available in the workspace.",
        },
        async (uri: URL) => {
            // if the URI is docs://workspace, return the list of files in the workspace
            // Otherwise read the specific file at the URI path
            if(uri.href === "docs://workspace/" || uri.href === "docs://workspace") {
                const files: string[] = [];

                for await (const filePath of walkDirectory(ALLOWED_DIR) ) {
                    const relativePath = path.relative(ALLOWED_DIR, filePath);
                    files.push(`docs://workspace/${relativePath.replace(/\\/g, "/")}`); // Normalize to forward slashes for cross-platform compatibility
                }

                return {
                    contents: [{
                        uri: "docs://workspace",
                        mimeType: "text/plain",
                        text: files.length > 0 ? `Workspace Files:\n${files.join("\n")}` : "The workspace is empty."
                    }]
                }
            }
            else {
                const absolutePath = getSecureAbsolutePath(uri.href.replace("docs//workspace/", ""));

                const content = await fs.readFile(absolutePath, "utf-8");
                const mimeType = getMimeType(path.extname(absolutePath).slice(1));
                
                return {
                    contents: [{
                        uri: uri.href,
                        mimeType,
                        text: content
                    }]
                }
            }
        }
    )
}