export const Color = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    cyan: "\x1b[36m",
    green: "\x1b[32m",
}

// For the terminal rendering
export const cyanTheme = (s: string) => `${Color.cyan}${s}${Color.reset}`;
export const boldTheme = (s: string) => `${Color.bold}${s}${Color.reset}`;
export const dimTheme = (s: string) => `${Color.dim}${s}${Color.reset}`;