import { 
    createPrompt, 
    isDownKey, 
    isEnterKey, 
    isTabKey, 
    isUpKey, 
    useKeypress, 
    useMemo, 
    useRef, 
    useState 
} from "@inquirer/core";

import { applySuggestion, computeSuggestions } from "../utils/helper.js";
import { boldTheme, cyanTheme, dimTheme } from "../utils/theme.js";

import type { InputConfig } from "./types.js";


export const Input = createPrompt<string, InputConfig>(
    (config, done) => {
        const lableName = config.message ?? "You";

        // Internal state management
        const [value, setValue] = useState<string>("");
        const [selectedIndex, setSelectedIndex] = useState<number>(0);
        const [dismissed, setDismissed] = useState<boolean>(false);
        const [status, setStatus] = useState<'loading' | 'idle' | 'done'>('idle');

        // Guards against processing the synthetic keypress events that readline
        const ref = useRef(false);

        // Re-Computing the suggestion whenever the input or the hit dismissed
        const suggestion = useMemo(() => !dismissed 
            ? computeSuggestions(value, config.slashCommands, config.workspaceFiles)
            : [],
        [value, dismissed]);

        const hasSuggestions = suggestion.length > 0;
        const activeSuggestion = hasSuggestions ? suggestion[selectedIndex] : undefined;

        // Adding the keypress functionalities
        useKeypress(async (key, rl) => {
            if(status !== "idle") {
                return;
            }

            if(ref.current) {
                return;
            }

            // Enter key - accept suggestion and submit the answer
            if(isEnterKey(key)) {
                if(activeSuggestion) {
                    const finalDraft = applySuggestion(value, activeSuggestion)
                    done(finalDraft);
                }
                else {
                    done(value)
                }
                return;
            }

            // Escape key - dismiss dropdown
            if(key.name === "escape") {
                setDismissed(true);
                return;
            }

            // Arrow up key - move the selection arrow to the one-step up
            if(isUpKey(key)) {
                if(hasSuggestions) {
                    setSelectedIndex((selectedIndex - 1) % suggestion.length)
                }
                return;
            }

            // Arrow down key - move the selection arrow to the one-step down
            if(isDownKey(key)) {
                if(hasSuggestions) {
                    setSelectedIndex((selectedIndex + 1) % suggestion.length)
                }
                return;
            }

            // Tab key - select the suggestion
            if(activeSuggestion && isTabKey(key)) {
                const fullcontext = applySuggestion(value, activeSuggestion);

                ref.current = true;
                rl.clearLine(0);
                rl.write(fullcontext);
                ref.current = false;

                setValue(fullcontext);
                setSelectedIndex(0);
                setDismissed(false);
                return;
            }

            // For regular other key presses
            setDismissed(false);
            setValue(rl.line);
            setSelectedIndex(0);
        });

        // Rendering the suggestions
        let output = `${cyanTheme(lableName)} ${value}`;    

        if(hasSuggestions) {
            const visibleSuggestions = suggestion.map((command, index) => {
                const hint = command.description ? `${dimTheme(" - " + command.description)}` : "";

                if(selectedIndex === index) {
                    return `   ${cyanTheme(">")} ${boldTheme(cyanTheme(command.name))}${hint}`;
                }
                return `   ${dimTheme(command.name) + hint}`;
            })

            if(suggestion.length > Number(process.env.MAX_VISIBLE_SUGGESTION)) {
                visibleSuggestions.push(`   ${dimTheme(`... ${suggestion.length - Number(process.env.MAX_VISIBLE_SUGGESTION)} more`)}`)
            }

            visibleSuggestions.push(dimTheme("↑↓ navigate  tab accept  enter submit  esc dismiss"))

            output += "\n" + visibleSuggestions.join("\n");
        }

        return output;
    }
)