import { GoogleGenAI } from "@google/genai";
import { Client } from "@modelcontextprotocol/sdk/client";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio";
import dotenv from "dotenv";
import * as readline from "readline";

dotenv.config();

const geminiai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY as string,
});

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

    // Connecting to the MCP Client
    const transport = new StdioClientTransport({
        command: "npx",
        args: ["tsx", "src/server.ts"],
        env: { ...process.env, MCP_WORKSPACE: process.cwd() },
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
    console.log(`Loaded ${localTools.length} tools. Type 'exit' to quit.\n`);

    // Workflow: 
    // 1. Chat sesstion created by loading the available tools
    // 2. User prompt is sent to the chat session
    // 3. If the response contains a tool call, the tool is executed by calling the MCP Client 
    // and the result is fed back to the chat session until there are no more tool calls in the response.
    // 4. The final response from the AI is printed on the terminal

    // Start the Chat session
    const chat = geminiai.chats.create({
        model: process.env.GEMINI_MODEL || "gemini-1.5-flash-lite-preview-0205",
        config: {
            tools: localTools,
            systemInstruction: "You are an expert coding assistant and document analyser with 25+ years of experience. You have access to the user's local file system. Be concise and explain the code you read or write. And also one thing you should keep in mind is that your name is Wizard-Bot.",
        }
    });


    // Chatting loop
    const askQuestion = () => {
        rl.question("You: ", async (prompt) => {
            if(prompt.toLowerCase() === "exit" || prompt.toLowerCase() === "quit") {
                console.log("Shutting down...");
                console.log(`\n [Tokens used: ]`);
                await transport.close();
                rl.close();
                process.exit(0);
            }

            try {
                let aiResponse = await chat.sendMessage({ message: prompt });

                // Handling the tools call and execution loop
                while(aiResponse.functionCalls && aiResponse.functionCalls.length > 0) {
                    const call = aiResponse.functionCalls[0];
                    if(call) {
                        console.log(`\n  [AI executing: ${call.name}]`);

                        try {
                            const toolResult = await mcpClient.callTool({
                                name: call.name as string,
                                arguments: call.args as Record<string, unknown>
                            })

                            const toolResultText = (toolResult.content as any)
                                .filter((c: { type: string, text: string }) => c.type === "text")
                                .map((c: { text: string }) => c.text)
                                .join("\n");

                            aiResponse = await chat.sendMessage({
                                message: [{
                                    functionResponse: {
                                        name: call.name as string,
                                        response: { result: toolResultText },
                                    }
                                }]
                            })
                        }
                        catch(error: any) {
                            console.log(`\n  [Tool failed: ${error.message}]`);

                            aiResponse = await chat.sendMessage({
                                message: [{
                                    functionResponse: {
                                        name: call.name as string,
                                        response: { error: error.message },
                                    }
                                }]
                            })
                        }
                    }

                }

                // Print the final AI response after all tool calls are handled
                console.log(`\nGemini AI:\n${aiResponse.text}\n`);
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