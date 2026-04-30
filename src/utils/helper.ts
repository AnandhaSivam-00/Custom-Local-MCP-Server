import type { Client } from "@modelcontextprotocol/sdk/client";
import fs from "fs/promises";
import path, { join } from "path";
import dotenv from "dotenv";
import type { AutoCompleteSuggestion } from "../services/types.js";
dotenv.config();

// Defining the fallback directory for the operations
export const ALLOWED_DIR = process.env.MCP_WORKSPACE_PATH ?
    path.resolve(process.env.MCP_WORKSPACE_PATH) :
    path.resolve(process.cwd(), "mcp_workspace") // If no path is provided use the current working dir as a path


// Helper function to search for files in a directory and its subdirectories that match a search term in their name. 
// It returns an array of matching file paths. The function uses an async generator to walk through the directory structure, 
// and it ignores certain common directories that are typically not relevant for searching (like node_modules, .git, etc.) 
// to improve performance and avoid unnecessary access errors.
const IGNORED_DIRS = ["node_modules", ".git", "dist", 'build', 'out', 'coverage', '.next', '.nuxt', '.vscode', '.idea', '.vs', 'vendor', 'bin', 'obj', 'logs', 'tmp', 'temp'];

/**
 * Recursively walks through a directory and its subdirectories.
 * @param dirPath absolute path for the directory
 */
export async function* walkDirectory(dirPath: string): AsyncGenerator<string> {
    try {
        const entries = await fs.readdir(dirPath, { withFileTypes: true });
        for(const entry of entries) {
            const fullPath = join(dirPath, entry.name);
            if(entry.isDirectory()) {
                if(!IGNORED_DIRS.includes(entry.name)) {
                    yield* walkDirectory(fullPath);
                }
            } 
            else {
                yield fullPath;
            }
        }
    }
    catch(error: any) {
        // Simply omit this directory if we don't have permission to read it
    }
}

/**
 * This helper function takes a user-provided path (which can be either relative or absolute) 
 * and resolves it to an absolute path within a predefined allowed directory (ALLOWED_DIR).
 * @param inputPath Relative / Absolute path as a string
 * @returns Returns the absolute resolved path from the input path
 */
export const getSecureAbsolutePath = (inputPath: string): string => {
    const sanitized = inputPath.replace(/^[/\\]/, "");
    const absolutePath = path.resolve(ALLOWED_DIR, sanitized);

    if(!absolutePath.startsWith(ALLOWED_DIR)) {
        throw new Error(`Path is outside the allowed directory: ${absolutePath}`);
    }
    return absolutePath;
}

/**
 * This helper function takes a file extension as input and returns the corresponding MIME type 
 * based on a predefined mapping.
 * @param extension extention of the file
 * @returns Returns the appropriate mimeType of the file content
 */
export const getMimeType = (extension: string): string => {
    const mimeTypes: Record<string, string> = {
        txt: "text/plain",
        md: "text/markdown",
        json: "application/json",
        js: "application/javascript",
        ts: "application/typescript",
        css: "text/css",
        html: "text/html",
        py: "text/x-python",
        xml: "application/xml",
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        gif: "image/gif",
        svg: "image/svg+xml"
    };

    return mimeTypes[extension] ?? "text/plain";
}

/**
 * Extracts "@mentioned" file names from the user prompt, reads each one as
 * an MCP resource, and injects the content as XML context into the prompt.
 * @param query User prompt (may contain one or more "@filename" references)
 * @param mcpClient Connected MCP Client instance
 * @returns The original query enriched with <context> block, or the original query unchanged if no mentions found
 */
export const extractResources = async (query: string, mcpClient: Client): Promise<string> => {
    const mentions = query.match(/@(\S+)/g)?.map((m) => m.slice(1)) ?? [];
    if(mentions.length === 0) return query;

    let context = "";

    for (const docId of mentions) {
        const { contents } = await mcpClient.readResource({
            uri: `docs://workspace/${docId}`
        })

        const resource = contents[0];
        if(!resource) {
            context += `\n<document id="${docId}">\n[No content returned]\n</document>\n`
            continue;
        }
        else {
            const text = "text" in resource ? resource.text : `[Binary file - cannot display ${docId}]`;
            context += `\n<document id="${docId}">\n${text}\n</document>\n`
        }
    }

    // Inject that content into the prompt
    return context ? `${query}\n\n<context>${context}</context>` : query;
}

/**
 * Checks if the user prompt is a slash command (e.g. "/format deposition.md"), fetches the corresponding MCP prompt, and returns the server-built messages.
 * Returns null if the query is not a slash command.
 * @param query User prompt (may start with a "/" command)
 * @param mcpClient Connected MCP Client instance
 * @returns Array of PromptMessages from the server, or null if not a command
 */
export const extractPromptCommand = async (query: string, mcpClient: Client) => {
    if(!query.startsWith("/")) return null;

    const [rawCommand, ...argParts] = query.slice(1).split(" ");
    const command = rawCommand?.trim().replace(/\W+$/, "");
    const argument = argParts.join(" ").trim();

    if(!command) return null;

    try {
        const { messages } = await mcpClient.getPrompt({
            name: command,
            // ...(argument && { arguments: { doc_id: argument } })
            arguments: argument ? { doc_id: argument }: {}
        }) 

        return messages;
    }
    catch(error: any) {
        throw new Error(`Prompt command "/${command}" failed: ${error.message}`);
    }
}

/**
 * Displays the list of the names that are related to the user input with a trigger
 * @param input Raw input from the user
 * @param slashCommands All the slash commands with description
 * @param workspaceFiles All the files from the current workspace
 * @returns Returns suggestions relevant to the current input.
 */
export const computeSuggestions = (
    input: string,
    slashCommands: AutoCompleteSuggestion[],
    workspaceFiles: string[]
): AutoCompleteSuggestion[] => {
    // Logic for the autocomplete for the "/" commands, triggers when type "/".
    // Prompts are must be on the first on the response from the user.
    if(input.startsWith("/") && !input.slice(1).includes(" ")) {
        const commandPartial = input.slice(1).toLowerCase();

        return slashCommands.filter(s => s.value.toLowerCase().includes(commandPartial));
    }

    // Logic for the autocomplete for the "@" commands, triggers when type "@".
    // Presents anywhere
    const matchObj = input.match(/@(\S*)$/);

    const maxSuggestionAllowed = process.env.MAX_VISIBLE_SUGGESTION ? Number(process.env.MAX_VISIBLE_SUGGESTION) : 3;

    if(matchObj) {
        const resourcePartial = (matchObj[1] ?? "").toLowerCase();
        return workspaceFiles
            .filter(r => r.toLowerCase().includes(resourcePartial))
            .slice(0, maxSuggestionAllowed)   // Only the first five result will shows
            .map((obj) => ({
                name: obj.split("/")[obj.split("/").length - 1] ?? obj,
                value: obj
            }));
    }

    return [];
}

/**
 * Replaces the "/" and "@" commands with respective names
 * @param input Raw user input
 * @param suggestion User selected suggestion
 */
export const applySuggestion = (
    input: string,
    suggestion: AutoCompleteSuggestion
): string => {
    if(input.startsWith("/")) {
        return `/${suggestion.name}`;
    }

    return input.replace(/@(\S*)$/, `@${suggestion.name}`);
}