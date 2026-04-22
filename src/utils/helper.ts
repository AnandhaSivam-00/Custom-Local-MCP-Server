import fs from "fs/promises";
import path, { join } from "path";
import dotenv from "dotenv";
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