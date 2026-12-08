import type { AgentName, Framework, Reason, SpecType } from './constants.js';

export type SpecTypeName = (typeof SpecType)[keyof typeof SpecType];
export type FrameworkName = (typeof Framework)[keyof typeof Framework];
export type AgentId = (typeof AgentName)[keyof typeof AgentName];
export type ReasonName = (typeof Reason)[keyof typeof Reason];

export interface SpecMeta {
  uses: Array<string>;
  key: Array<string>;
  pattern?: string;
  store?: string;
  view?: string;
  code: Array<string>;
  route?: string;
}

export interface Spec {
  type: SpecTypeName;
  declaredType?: string;
  name: string;
  path: string;
  meta: SpecMeta;
  sections: Record<string, string>;
  raw: string;
  // Contents of each code file, by the path the header gives.
  code: Record<string, string>;
}

export interface Operation {
  name: string;
  params: Array<string>;
}

export interface LoadParam {
  // What the source receives.
  name: string;
  // Name of the route or query param.
  param: string;
  query: boolean;
}

export interface Load {
  name: string;
  source: string;
  params: Array<LoadParam>;
}

export interface ColorToken {
  name: string;
  light: string;
  dark: string;
}

export interface Theme {
  mode: string;
  toggle: string;
  colors: Array<ColorToken>;
  font: string;
  fontSize: string;
  unit: string;
  radius: string;
}

export interface Project {
  root: string;
  // Contents of spec/style.md.
  style?: string;
  specs: Array<Spec>;
  notes: Partial<Record<FrameworkName, string>>;
}

export interface SpecRecord {
  type: SpecTypeName;
  raw: string;
  // Interface hash of each dependency when this spec was built.
  deps: Record<string, string>;
  cacheVersion: string;
}

export interface AppState {
  specs: Record<string, SpecRecord>;
}

export interface Step {
  reason: ReasonName;
  name: string;
  type: SpecTypeName;
  before?: string;
  // Undefined when the spec was removed.
  record?: SpecRecord;
}

export interface CommandResult {
  ok: boolean;
  output: string;
}

export interface CommandOptions {
  cwd: string;
  input?: string;
  // Called with each line as the command prints it.
  onLine?: (line: string) => void;
}

export type CommandRunner = (command: Array<string>, options: CommandOptions) => Promise<CommandResult>;

// Runs until the user stops it.
export type AppServer = (command: Array<string>, cwd: string) => Promise<void>;

export interface AgentOptions {
  cwd: string;
  readOnly: boolean;
  // Called with what the agent is doing.
  onActivity?: (line: string) => void;
}

export type Agent = (prompt: string, options: AgentOptions) => Promise<CommandResult>;

export interface Config {
  agent: AgentId;
  frameworks: Array<FrameworkName>;
  customCommand?: Array<string>;
  performance: boolean;
}

export interface FrameworkDefinition {
  scaffold: Array<string>;
  install: Array<string>;
  verify: Array<Array<string>>;
  // Starts the dev server and opens the browser.
  dev: Array<string>;
  // How the starter's own README begins, so it can be replaced.
  starterReadme: string;
  notes: string;
  language: string;
  // The file whose presence means the app was created.
  manifest: string;
  themePath: string;
  // Extension of hand-written files this framework can use.
  codeExtension: string;
  unavailableStorage: Array<string>;
  // Tools the user installs first, for the app's README.
  requires?: string;
}

export interface RunOptions {
  project: Project;
  framework: FrameworkName;
  agent: Agent;
  exec: CommandRunner;
  log: (line: string) => void;
  // Adds the performance rules to every step.
  performance?: boolean;
  // Specs to run again even though nothing changed.
  rerun?: Array<string>;
}

export interface DriftReport {
  report: string;
  filesChanged: boolean;
}
