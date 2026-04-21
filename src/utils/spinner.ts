export class Spinner {
    private frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
    private currentFrameIndex = 0;
    private intervalId: NodeJS.Timeout | null = null;
    private message: string;

    constructor(message: string) {
        this.message = message;
    }

    /**
     * Starts the spinner animation in the CLI with the provided message.
     */
    start() {
        this.intervalId = setInterval(() => {
            const frame = this.frames[this.currentFrameIndex % this.frames.length];
            process.stdout.write(`\r${frame} ${this.message}...`);
            this.currentFrameIndex++;
        }, 80);
    }

    /**
     * Stops the spinner animation and clears the line in the CLI.
     */
    stop() {
        if(this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
            // Clear the spinner before the ai printing starts
            process.stdout.write("\r\x1b[K");
        }            
    }
}