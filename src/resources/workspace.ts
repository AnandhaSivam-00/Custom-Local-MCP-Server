import { ResourceTemplate, type McpServer } from "@modelcontextprotocol/sdk/server/mcp";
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
            const files: string[] = [];

            for await (const filePath of walkDirectory(ALLOWED_DIR)) {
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
    );

    server.registerResource(
        "workspace-file",
        new ResourceTemplate("docs://workspace/{+path}", {
            list: async () => {
                const resources = [];
                for await (const filePath of walkDirectory(ALLOWED_DIR)) {
                    const relativePath = path.relative(ALLOWED_DIR, filePath);
                    resources.push({
                        uri: `docs://workspace/${relativePath.replace(/\\/g, "/")}`,
                        name: relativePath,
                        mimeType: getMimeType(path.extname(filePath).slice(1))
                    });
                }
                return { resources };
            }
        }),
        {
            title: "Workspace File",
            description: "Read a specific file from the workspace by its relative path."
        },
        async (uri: URL, variables: Record<string, string | string[]>) => {
            const rawPath = Array.isArray(variables["path"]) ? variables["path"].join("/") : variables["path"] ?? "";

            const relativePath = decodeURIComponent(rawPath);
            const absolutePath = getSecureAbsolutePath(relativePath);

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
    )
}