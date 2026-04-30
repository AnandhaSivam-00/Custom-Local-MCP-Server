import type { Client } from "@modelcontextprotocol/sdk/client";
import type { ChatSessionManager } from "../utils/sessionManager.js";

export const runToolCallLoop = async (
    response: any,
    mcpClient: Client,
    ai: ChatSessionManager
) => {
    let aiResponse = response;

    // Handling the tools call and execution loop
    while (aiResponse.functionCalls && aiResponse.functionCalls.length > 0) {
        const call = aiResponse.functionCalls[0];
        if(!call) {
            break;
        }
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

            aiResponse = await ai.sendPromptStreamed({
                message: [{
                    functionResponse: {
                        name: call.name as string,
                        response: { result: toolResultText },
                    }
                }]
            });
        }
        catch (error: any) {
            console.log(`\n[Tool failed: ${error.message}]`);

            aiResponse = await ai.sendPromptStreamed({
                message: [{
                    functionResponse: {
                        name: call.name as string,
                        response: { error: error.message },
                    }
                }]
            });
        }

    }

    return aiResponse
}