/**
 * Team setup and Claude Code plugin integration.
 *
 * A team opts a repository in by committing `ctxflow.config.json` (the marker) and a
 * `.claude/settings.json` that points Claude Code at the ctxflow plugin. Teammates then
 * only clone, trust the folder and install the plugin once; Claude joins for them.
 */
export declare const PLUGIN_NAME = "ctxflow";
export declare const MARKETPLACE_NAME = "ctxflow";
export declare const DEFAULT_MARKETPLACE_REPO = "torajim/ctxflow";
export declare const TEAM_MARKER = "ctxflow.config.json";
export declare const CTXFLOW_PERMISSION = "Bash(ctxflow:*)";
/** Set at bundle time for the copy of the CLI that ships inside the plugin. */
export declare function isPluginBuild(): boolean;
/**
 * Walk up from startDir to the nearest directory holding the team marker, stopping at
 * the git root so a stray marker above the repository never opts it in.
 */
export declare function findTeamRoot(startDir: string): string | null;
/**
 * Whether Claude Code loads ctxflow's hooks from the plugin in this project, in which
 * case ctxflow must not also write them into .claude/settings.local.json (every hook
 * would then run twice and inject the team context twice).
 */
export declare function pluginProvidesHooks(projectRoot: string): boolean;
export interface InitResult {
    settingsFile: string;
    markerFile: string;
    createdMarker: boolean;
}
/**
 * Write the files a team commits so every clone picks ctxflow up: the plugin's
 * marketplace and enablement in .claude/settings.json, the ctxflow.config.json marker,
 * and a .gitignore entry for local state. Existing settings are merged, not replaced.
 */
export declare function initTeam(projectRoot: string, marketplaceRepo?: string): InitResult;
/** SessionStart context for a Claude session in a team repository that has not joined yet. */
export declare function joinNudge(): string;
