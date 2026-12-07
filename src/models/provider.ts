import { ProviderCustomMapping } from './providerCustomMapping';

export type Provider = {
  name: string;
  domains: { host: string; test: RegExp }[];
  /**
   * Candidate URLs that serve the repository's `.vscode/settings.json`,
   * grouped per file location and ordered from the current directory up to the
   * repository root. Each group lists alternative URLs for the same file (for
   * example different refs); the first readable URL of a group wins.
   */
  getRepositorySettingsUrlGroups?: (href: string) => string[][];
  selectors: {
    filename: string;
    icon: string;
    row: string;
    detect: string | null;
  };
  canSelfHost: boolean;
  isCustom: boolean;
  onAdd: (row: HTMLElement, callback: () => void) => void;
  getIsDirectory: (params: { row: HTMLElement; icon: HTMLElement }) => boolean;
  getIsSubmodule: (params: { row: HTMLElement; icon: HTMLElement }) => boolean;
  getIsSymlink: (params: { row: HTMLElement; icon: HTMLElement }) => boolean;
  getIsExpanded?: (params: { row: HTMLElement; icon: HTMLElement }) => boolean;
  getIsLightTheme: () => boolean;
  replaceIcon: (oldIcon: HTMLElement, newIcon: HTMLElement) => void;
  transformFileName: (
    rowEl: HTMLElement,
    iconEl: HTMLElement,
    fileName: string
  ) => string;
  /**
   * Array of custom mappings for special folder/file handling, e.g. workflows, actions, etc.
   */
  customMappings?: ProviderCustomMapping[];
};

export type Domain = Pick<Provider, 'name' | 'isCustom'> & {
  isDefault: boolean;
};

export type ProviderMap = Record<string, string>;
