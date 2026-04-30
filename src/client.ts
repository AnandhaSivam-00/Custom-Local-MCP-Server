import { Client } from "@modelcontextprotocol/sdk/client";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio";
import dotenv from "dotenv";
import type { GetPromptResult } from "@modelcontextprotocol/sdk/types";

import { getUserInput } from "./services/autocomplete.js";
import { runToolCallLoop } from "./services/toolCalls.js";
import { ChatSessionManager } from "./utils/sessionManager.js";
import { extractPromptCommand, extractResources } from "./utils/helper.js";
import type { AutoCompleteSuggestion } from "./services/types.js";
import { Input } from "./services/autocompleteInput.js";

dotenv.config();

const mcpClient = new Client(
    { name: "local-file-system-client", version: "1.0.0" },
    { capabilities: {} }
)

async function runClient() {
    console.log("Starting the MCP Client...");

    const ai = new ChatSessionManager();

    // Connecting to the MCP Client
    const transport = new StdioClientTransport({
        command: "npx",
        args: ["tsx", "src/server.ts"],
    });

    await mcpClient.connect(transport);
    console.log("Connected to MCP Server!");

    // Fetching and translating tools
    const { tools } = await mcpClient.listTools();
    const localTools = tools.map((tool) => ({
        functionDeclarations: [
            {
                name: tool.name,
                description: tool.description as string,
                parameters: tool.inputSchema as any,
            }
        ]
    }));
    console.log(`Loaded ${localTools.length} tools.`);

    // Fetch available prompts from the MCP server
    const { prompts } = await mcpClient.listPrompts();
    console.log(`Loaded ${prompts.length} prompts: ${prompts.map(p => p.name).join(", ")}`);
    
    // Fetch available resources
    const { resources } = await mcpClient.listResources();
    console.log(`Loaded ${resources.length} resources: ${resources.map(r => r.uri).join(", ")}`);
    
    console.log("Type 'exit' to quit.\n")

    // Workflow: 
    // 1. Chat sesstion created by loading the available tools
    // 2. User prompt is sent to the chat session
    // 3. If the response contains a tool call, the tool is executed by calling the MCP Client 
    // and the result is fed back to the chat session until there are no more tool calls in the response.
    // 4. The final response from the AI is printed on the terminal

    // Start the Chat session
    const chat = await ai.createChatSession(localTools);

    // Preparing for the autocomplete operations
    const slashCommands: AutoCompleteSuggestion[] = prompts.map((p) => ({
        name: p.name,
        value: p.name,
        description: p.description ?? undefined
    }));

    // Fetching the all files from the current workspace
    const workspaceFiles: string[] = [];

    const refreshWorkspaceFiles = async () => {
        try {
            const { contents } = await mcpClient.readResource({ uri: "docs://workspace" });
    
            const lines = (contents[0] && "text" in contents[0]) ? contents[0].text.split("\n") : "";
                // workspaceFiles.length = 0;
                for (const line of lines) {
                    if(line.startsWith("docs://workspace/")) {
                        workspaceFiles.push(line.replace("docs://workspace/", ""));
                    }
                }
        }
        catch(error: any) {
            // Return nothing
        }
    }

    // Chatting loop
    while(true) {
        await refreshWorkspaceFiles();

        let userResponse: string;

        try {
            userResponse = await Input({
                message: "You: ",
                slashCommands,
                workspaceFiles
            });
        }
        catch(error: any) {
            if(error?.name === "ExitPromptError") {
                userResponse = "exit";
            }
            else {
                throw error;
            }
        }

        userResponse = userResponse.trim();

        if(!userResponse) {
            continue;
        }

        if(userResponse.toLowerCase() === "exit" || userResponse.toLowerCase() === "quit") {
            console.log("Shutting down...");

            const metrics = ai.getSessionReport().metrics;
            console.log(`\nTokens used: [Input Tokens: ${metrics.totalPromptTokens}, Output Tokens: ${metrics.totalOutputTokens}, Total Tokens: ${metrics.grandTotalTokens}]`);

            const inputCost = ((metrics.totalPromptTokens / 1000000) * 0.25).toFixed(3);
            const outputCost = ((metrics.totalOutputTokens / 1000000) * 1.50).toFixed(3);
            const totalCost = (parseFloat(inputCost) + parseFloat(outputCost)).toFixed(3);
            console.log(`Total amount spent for this session: [Input: ${inputCost}, Output: ${outputCost}, Total: ${totalCost}]`);

            await transport.close();
            process.exit(0);
        }

        if(!userResponse) {
            continue;
        }

        try {
            // Handling the "/" commands
            const promptMessage = await extractPromptCommand(userResponse, mcpClient);

            if(promptMessage) {
                for (const message of promptMessage as GetPromptResult["messages"]) {
                    if(message.content.type === "text") {
                        const response = await ai.sendPromptStreamed(message.content.text)

                        await runToolCallLoop(response, mcpClient, ai)
                    }
                }
                process.stdout.write("\n");
                continue;
            }

            const enhancedPrompt = await extractResources(userResponse, mcpClient);
            const response = await ai.sendPromptStreamed(enhancedPrompt);
            await runToolCallLoop(response, mcpClient, ai);
            process.stdout.write("\n");
        }
        catch(error: any) {
            console.error(`\nError communicating with AI: ${error.message}\n`);
        }
    }
}

runClient().catch((error: any) => {
    console.error(`Getting an error while running the client: ${error}`);
    process.exit(1);
})