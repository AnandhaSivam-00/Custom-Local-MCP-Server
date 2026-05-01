export type AutoCompleteSuggestion = {
    name: string;
    value: string;
    description?: string | undefined;
}

export interface InputConfig {
    message: string;
    slashCommands: AutoCompleteSuggestion[];
    workspaceFiles: string[];
}