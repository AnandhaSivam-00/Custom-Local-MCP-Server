import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import { z } from "zod"
import fs from "fs/promises";

import { getSecureAbsolutePath } from "../utils/helper.js";

export const registerPrompts = (server: McpServer) => {
    // Analysing the code file
    server.registerPrompt(
        "analyse_code",
        {
            title: "Code Analyser",
            description: "Analyzes a file in the workspace and explains what it does.",
            argsSchema: {
                filePath: z.string().describe("Analyzes a file in the workspace and explains what it does.")
            }
        },
        async ({ filePath }) => {
            const absolutePath = getSecureAbsolutePath(filePath);

            const content = await fs.readFile(absolutePath, "utf-8");

            return {
                messages: [{
                    role: "user",
                    content: {
                        type: "text",
                        text: `Please analyze the following file (${filePath}) and explain:
                        1. What it does at a high level
                        2. Key functions or classes
                        3. Any potential issues or improvements
                        \`\`\`${content}\`\`\``
                    }
                }]
            }
        }
    )

    // Generate the file from a description
    server.registerPrompt(
        "generate_file",
        {
            title: "File Generator",
            description: "Generates code or content for a new file based on a description.",
            argsSchema: {
                fileName: z.string().describe("The name of the file to generate (e.g. utils.ts)."),
                description: z.string().describe("What the file should do or contain."),
                language: z.string().optional().describe("Programming language (e.g. typescript, python).")
            }
        },
        async ({ fileName, description, language }) => {
            return {
                messages: [{
                    role: "user",
                    content: {
                        type: "text",
                        text: `Generate the content for a file named "${fileName}". 
                        Language: ${language ?? "auto-detect from filename"} 
                        Purpose: ${description}
                        Rules:
                        - Return ONLY the file content, no explanation outside of code comments.
                        - Use best practices for the language.
                        - After writing, use the write_local_file tool to save it.`
                    }
                }]
            }
        }
    )

    // Summarize the entire workspace
    server.registerPrompt(
        "summarize_workspace",
        {
            title: "Workspace Summarizor",
            description: "Gives a high-level summary of all files in the workspace.",
            argsSchema: {}
        },
        async () => {
            return {
                messages: [{
                    role: "user",
                    content: {
                        type: "text",
                        text: `Use the search_local_files tool to list all files in the workspace, then read the most relevant ones and provide a structured summary:
                        - Project type and purpose
                        - Key files and their roles
                        - Overall architecture`
                    }
                }]
            }
        }
    )
}