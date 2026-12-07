import { ParseError, parse as parseJsonc } from 'jsonc-parser';
import {
  availableIconPacks,
  IconAssociations,
  IconPackValue,
} from 'material-icon-theme';

const MATERIAL_ICON_THEME_PREFIX = 'material-icon-theme.';
const ACTIVE_ICON_PACK_SETTING = `${MATERIAL_ICON_THEME_PREFIX}activeIconPack`;
const FILE_ASSOCIATIONS_SETTING = `${MATERIAL_ICON_THEME_PREFIX}files.associations`;
const FOLDER_ASSOCIATIONS_SETTING = `${MATERIAL_ICON_THEME_PREFIX}folders.associations`;

const VALID_ICON_PACKS = new Set<string>([...availableIconPacks, '']);

export type VscodeMaterialIconSettings = {
  iconPack?: IconPackValue;
  fileAssociations?: IconAssociations;
  folderAssociations?: IconAssociations;
};

export type VscodeSettingsSource =
  | { kind: 'none' }
  /**
   * Settings contents ordered from the repository root to the current
   * directory, so later entries override earlier ones.
   */
  | { kind: 'contents'; contents: string[] }
  | { kind: 'error'; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseVscodeSettings(
  contents: string
): Record<string, unknown> | undefined {
  const errors: ParseError[] = [];
  const source =
    contents.charCodeAt(0) === 0xfeff ? contents.slice(1) : contents;
  const parsed: unknown = parseJsonc(source, errors, {
    allowTrailingComma: true,
  });

  if (errors.length > 0 || !isRecord(parsed)) return undefined;
  return parsed;
}

function parseAssociations(value: unknown): IconAssociations | undefined {
  if (!isRecord(value)) return undefined;

  const associations: IconAssociations = {};
  for (const [pattern, icon] of Object.entries(value)) {
    if (typeof icon === 'string' && icon.length > 0) {
      associations[pattern] = icon;
    }
  }

  return Object.keys(associations).length > 0 ? associations : undefined;
}

export function mergeMaterialIconSettings(
  contents: string[]
): VscodeMaterialIconSettings | undefined {
  let merged: VscodeMaterialIconSettings | undefined;

  for (const content of contents) {
    const settings = extractMaterialIconSettings(content);
    if (!settings) continue;

    merged = {
      iconPack: settings.iconPack ?? merged?.iconPack,
      fileAssociations: {
        ...merged?.fileAssociations,
        ...settings.fileAssociations,
      },
      folderAssociations: {
        ...merged?.folderAssociations,
        ...settings.folderAssociations,
      },
    };
  }

  return merged;
}

export function extractMaterialIconSettings(
  contents: string
): VscodeMaterialIconSettings | undefined {
  const settings = parseVscodeSettings(contents);
  if (!settings) return undefined;

  const rawIconPack = settings[ACTIVE_ICON_PACK_SETTING];
  const iconPack =
    typeof rawIconPack === 'string' && VALID_ICON_PACKS.has(rawIconPack)
      ? (rawIconPack as IconPackValue)
      : undefined;
  const fileAssociations = parseAssociations(
    settings[FILE_ASSOCIATIONS_SETTING]
  );
  const folderAssociations = parseAssociations(
    settings[FOLDER_ASSOCIATIONS_SETTING]
  );

  if (!iconPack && !fileAssociations && !folderAssociations) return undefined;

  return { iconPack, fileAssociations, folderAssociations };
}
