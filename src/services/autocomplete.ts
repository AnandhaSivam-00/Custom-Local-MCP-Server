import { input, search } from "@inquirer/prompts";
import type { Client } from "@modelcontextprotocol/sdk/client";
import type { ListPromptsResult, ListResourcesResult } from "@modelcontextprotocol/sdk/types";

export const getUserInput = async (
    prompts: ListPromptsResult["prompts"], 
    resource: ListResourcesResult["resources"],
    mcpClinet: Client
): Promise<string | null> => {
    try {
        let response = await input({ message: "You: " })
        response = response.trim();

        if(!response) {
            return "";
        }

        if(response.toLowerCase() === "exit" || response.toLowerCase() === "quit") {
            return null;
        }

        // Logic for the autocomplete for the "/" commands, triggers when type "/".
        // Prompts are must be on the first on the response from the user.
        if(response.startsWith("/") && !response.slice(1).includes(" ")) {
            const commandPartial = response.slice(1).toLowerCase();

            const selectedPrompt = await search({
                message: "Select a prompt command",
                source: async (input) => {
                    const filter = (input ?? commandPartial).toLowerCase(); // This must be string or ListPromptsResult type

                    return prompts.filter(p => p.name.toLowerCase().includes(filter))
                        .map((obj) => ({
                            name: `/${obj.name}`,
                            value: obj.name,
                            description: obj.description ?? ""
                        }));
                }
            })

            // If the prompt is chosen, then ask for the argument that must needed
            const chosenPrompt = prompts.find(p => p.name === selectedPrompt);
            const requiredArgs = chosenPrompt?.arguments?.filter(a => a.required) ?? [];

            if(requiredArgs.length > 0) {
                const argParts: string[] = [];
                for (const arg of requiredArgs) {
                    const val = await input({
                        message: `${arg.name} ${arg.description ? ` (${arg.description})` : ""}`
                    })
                    argParts.push(val.trim());
                }

                return `/${selectedPrompt} ${argParts.join(" ")}`;
            }

            return `/${selectedPrompt}`;
        }

        // Logic for the autocomplete for the "@" commands, triggers when type "@".
        // Presents anywhere
        const matchObj = response.match(/@(\S*)$/);

        if(matchObj) {
            const resourcePartial = (matchObj[1] ?? "").toLowerCase();
            const currentWorkspaceURI = resource[0] ? resource[0].uri : undefined;

            if(!currentWorkspaceURI) {
                throw new Error("The Resouce is not found with a URI");
            }

            // Fetching the all files from the current workspace
            let allFiles: string[] = [];
            try {
                const { contents } = await mcpClinet.readResource({ uri: currentWorkspaceURI });

                allFiles = (contents[0] && "text" in contents[0]) 
                    ? contents[0].text.split("\n").filter(l => l.startsWith(currentWorkspaceURI)).map(l => l.replace(currentWorkspaceURI, "")) 
                    : []
            }
            catch(error: any) {
                // Return nothing
            }

            if(allFiles.length === 0) {
                console.log("\n[No files found in workspace]");
                return response;
            }

            const selectedFile = await search({
                message: "Select a file",
                source: async (input) => {
                    const filter = (input ?? resourcePartial).toLowerCase();
                    return allFiles
                        .filter(r => r.toLowerCase().includes(filter))
                        .map((obj) => ({
                            name: obj,
                            value: obj
                        }));
                }
            })

            return response.replace(/@(\S*)$/, `@${selectedFile}`);
        }

        return response;
    }
    catch(error: any) {
        if(error?.name === "ExitPromptError") {
            return null;
        }
        throw error;
    }
}