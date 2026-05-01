import { GenerateContentResponse, GoogleGenAI, type Chat } from "@google/genai";
import { Spinner } from "./spinner.js";

export class ChatSessionManager {
    private geminiai: GoogleGenAI;
    private chat: Chat | undefined;
    private sessionStats = {
        totalPromptTokens: 0,
        totalOutputTokens: 0,
        grandTotalTokens: 0
    }

    /**
     * Initializes the ChatSessionManager with a GoogleGenAI instance using the provided API key.
     */
    constructor() {
        this.geminiai = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY as string,
        });
    }

    /**
     * This function creates a new chat session with the Gemini AI model and configures 
     * it with the provided local tools and system instructions.
     * @param localTools Getting the formated available tools data
     * @returns Returns the instance of the current chat session
     */
    async createChatSession(localTools: {
        functionDeclarations: {
            name: string;
            description: string;
            parameters: any;
        }[];
    }[]): Promise<Chat> {
        this.chat = this.geminiai.chats.create({
            model: process.env.GEMINI_MODEL || "gemini-1.5-flash-lite-preview-0205",
            config: {
                tools: localTools,
                systemInstruction: "You are an expert coding assistant and document analyser with 25+ years of experience. You have access to the user's local file system. Be concise and explain the code you read or write. And also one thing you should keep in mind is that your name is Wizard-Bot. Don't need to provide the full content in the chat, like if I ask you to write someting in the file means, you don't need to provide the full content in the chat.",
            }
        });

        return this.chat;
    }

    /**
     * This function sends a user prompt to the active chat session and returns the AI's response as a raw string.
     * @param prompt Getting the user prompt / context and then feeded into the ai's session
     * @returns Returns the response with a some metadata
     */
    async sendPrompt(prompt: any): Promise<any> {
        if(!this.chat) {
            throw new Error("Chat session not initialized. Call createChatSession() first.");
        }
        
        const response = await this.chat.sendMessage({ message: prompt });
        
        // updating the session stats with the token usage from the response
        const usage = response.usageMetadata;
        if(usage) {
            this.sessionStats.totalPromptTokens += usage.promptTokenCount || 0;
            this.sessionStats.totalOutputTokens += usage.candidatesTokenCount || 0;
            this.sessionStats.grandTotalTokens += usage.totalTokenCount || 0;
        }

        return response;
    }
    
    /**
     * This function sends a user prompt to the active chat session, writes the response to a cli as real-time chunks and returns the AI's response.
     * @param prompt Getting the user prompt / context and then feeded into the ai's session as a stream
     * @returns Returns the response with a some metadata
    */
    async sendPromptStreamed(prompt: any): Promise<any> {
        if(!this.chat) {
            throw new Error("Chat session not initialized. Call createChatSession() first.");
        }

        let fullResponse: any = null;
        let hasStartedPrinting = false;
        let allFunctionCalls: any[] = [];

        const spinner = new Spinner("Thinking");
        spinner.start();

        try {
            const stream = await this.chat.sendMessageStream({ message: prompt });
    
            for await (const chunk of stream) {
                const isFunctionCallChunk = chunk.functionCalls && chunk.functionCalls.length > 0;

                if(isFunctionCallChunk) {
                    allFunctionCalls = chunk.functionCalls as any[];
                }

                try {
                    if(!isFunctionCallChunk) {
                        const chunkText = chunk.text;
                        if(chunkText) {
                            if(!hasStartedPrinting) {
                                spinner.stop();
                                process.stdout.write("\nWizard-Bot: ");
                                hasStartedPrinting = true;
                            }
                            process.stdout.write(chunkText);
                        }
                    }
                }
                catch(error: any) {
                    // Do nothing
                }
    
                fullResponse = chunk;
            }

            if(allFunctionCalls.length > 0 && fullResponse) {
                fullResponse = { ...fullResponse, functionCalls: allFunctionCalls }
            }
    
            if(!hasStartedPrinting) {
                spinner.stop();
            }
    
            // Track token usage from the final chunk
            const usage = fullResponse?.usageMetadata;
            if(usage) {
                this.sessionStats.totalPromptTokens += usage.promptTokenCount || 0;
                this.sessionStats.totalOutputTokens += usage.candidatesTokenCount || 0;
                this.sessionStats.grandTotalTokens += usage.totalTokenCount || 0;
            }
    
            return fullResponse;
        }
        catch(error: any) {
            throw error;
        }
        finally {
            spinner.stop();
        }

    }

    /**
     * This function returns the session report which includes the total prompt tokens, total output tokens, grand total tokens, 
     * and total amount spent for the session.
     * @returns Returns the object of session details
     */
    getSessionReport() {
        return {
            status: "Session Ended",
            metrics: this.sessionStats
        }
    }
}