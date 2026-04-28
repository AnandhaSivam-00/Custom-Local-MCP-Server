import { Client } from "@modelcontextprotocol/sdk/client";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio";
import dotenv from "dotenv";
import * as readline from "readline";
import { ChatSessionManager } from "./utils/sessionManager.js";
import { extractPromptCommand, extractResources } from "./utils/helper.js";
import type { GetPromptResult, PromptMessage } from "@modelcontextprotocol/sdk/types";

dotenv.config();

// Setting up the terminal interface
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
});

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

    // Chatting loop
    const askQuestion = () => {
        rl.question("You: ", async (prompt) => {
            if(prompt.toLowerCase() === "exit" || prompt.toLowerCase() === "quit") {
                console.log("Shutting down...");

                const metrics = ai.getSessionReport().metrics;
                console.log(`\nTokens used: [Input Tokens: ${metrics.totalPromptTokens}, Output Tokens: ${metrics.totalOutputTokens}, Total Tokens: ${metrics.grandTotalTokens}]`);

                const inputCost = ((metrics.totalPromptTokens / 1000000) * 0.25).toFixed(3);
                const outputCost = ((metrics.totalOutputTokens / 1000000) * 1.50).toFixed(3);
                const totalCost = (parseFloat(inputCost) + parseFloat(outputCost)).toFixed(3);
                console.log(`Total amount spent for this session: [Input: ${inputCost}, Output: ${outputCost}, Total: ${totalCost}]`);

                await transport.close();
                rl.close();
                process.exit(0);
            }

            try {
                let aiResponse = undefined;

                // Handling the "/" commands
                const promptMessage = await extractPromptCommand(prompt, mcpClient);

                if(promptMessage) {
                    for (const message of promptMessage as GetPromptResult["messages"]) {
                        if(message.content.type === "text") {
                            aiResponse = await ai.sendPromptStreamed(message.content.text)
                        }
                    }
                    askQuestion();
                    return;
                }

                const enhancedPrompt = await extractResources(prompt, mcpClient);

                rl.pause();
                aiResponse = await ai.sendPromptStreamed(enhancedPrompt);
                rl.resume();

                // Handling the tools call and execution loop
                while(aiResponse.functionCalls && aiResponse.functionCalls.length > 0) {
                    const call = aiResponse.functionCalls[0];
                    if(call) {
                        console.log(`\n[Executing tool: ${call.name}]`);

                        try {
                            const toolResult = await mcpClient.callTool({
                                name: call.name as string,
                                arguments: call.args as Record<string, unknown>
                            })

                            const toolResultText = (toolResult.content as any)
                                .filter((c: { type: string, text: string }) => c.type === "text")
                                .map((c: { text: string }) => c.text)
                                .join("\n");

                            rl.pause();
                            aiResponse = await ai.sendPromptStreamed({
                                message: [{
                                    functionResponse: {
                                        name: call.name as string,
                                        response: { result: toolResultText },
                                    }
                                }]
                            })
                            rl.resume();
                        }
                        catch(error: any) {
                            console.log(`\n[Tool failed: ${error.message}]`);

                            rl.pause();
                            aiResponse = await ai.sendPromptStreamed({
                                message: [{
                                    functionResponse: {
                                        name: call.name as string,
                                        response: { error: error.message },
                                    }
                                }]
                            })
                            rl.resume();
                        }
                    }

                }

                // Print the final AI response after all tool calls are handled
                // console.log(`${aiResponse.text}\n`);
            }
            catch(error: any) {
                console.error(`\nError communicating with AI: ${error.message}\n`);
            }

            askQuestion(); // Loop back for the next question
        })
    }

    askQuestion();
}

runClient().catch((error: any) => {
    console.error(`Getting an error while running the client: ${error}`);
    process.exit(1);
})