/**
 * Teammates' notes go straight into this worker's model context, so bound their size:
 * a runaway or hostile note must not crowd out the conversation.
 */
export declare const MAX_NOTE_CHARS = 2000;
/**
 * How to work alongside teammates' uncommitted code. Without this, an assistant that
 * knows about a teammate's change but can't run it writes for the code it can see:
 * fallbacks for the old schema, tests that recreate the change by hand, or its own
 * version of lines the teammate already rewrote, which then conflict on merge.
 */
export declare function integrationGuidance(): string;
/** Asks the model to keep this worker's approach notes, which is what teammates see. */
export declare function notesInstruction(mySessionId: string | null): string;
/**
 * Shown once when a Claude session starts. Teammates' status only appears once there
 * are teammates, but the notes have to be written from the start to be there for them.
 */
export declare function generateSessionStartContext(mySessionId: string): string;
export declare function generateContext(mySessionId: string | null, format: "hook" | "text", 
/** Project-relative path of the file a tool is about to touch, if any. */
focusFile?: string | null): string;
