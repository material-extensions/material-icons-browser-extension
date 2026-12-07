import { IconAssociations, IconPackValue } from 'material-icon-theme';
import Browser from 'webextension-polyfill';
import { normalizeFolderColor } from './folder-color';
import { FolderTheme, normalizeFolderTheme } from './folder-theme';
import { hardDefaults } from './user-config';
import {
  mergeMaterialIconSettings,
  VscodeMaterialIconSettings,
  VscodeSettingsSource,
} from './vscode-settings';

export type ResolvedVscodeSettings = VscodeMaterialIconSettings & {
  detection?: { kind: 'none' | 'contents' | 'error'; message?: string };
};

export type ResolvedPageConfig = {
  iconPack: IconPackValue;
  fileBindings?: IconAssociations;
  folderBindings?: IconAssociations;
  folderColor: string;
  fileColor: string;
  folderTheme: FolderTheme;
  enabled: boolean;
  vscodeSettings?: ResolvedVscodeSettings;
};

export async function getResolvedPageConfig(
  domain = window.location.hostname,
  vscodeSettingsSource: VscodeSettingsSource = { kind: 'none' }
): Promise<ResolvedPageConfig> {
  const result = await Browser.storage.sync.get({
    [`${domain}:iconPack`]: null,
    'default:iconPack': hardDefaults.iconPack,
    [`${domain}:fileIconBindings`]: null,
    'default:fileIconBindings': hardDefaults.fileIconBindings,
    [`${domain}:folderIconBindings`]: null,
    'default:folderIconBindings': hardDefaults.folderIconBindings,
    [`${domain}:folderColor`]: null,
    'default:folderColor': hardDefaults.folderColor,
    [`${domain}:fileColor`]: null,
    'default:fileColor': hardDefaults.fileColor,
    [`${domain}:folderTheme`]: null,
    'default:folderTheme': hardDefaults.folderTheme,
    [`${domain}:extEnabled`]: null,
    'default:extEnabled': hardDefaults.extEnabled,
  });

  const parsedVscodeSettings =
    vscodeSettingsSource.kind === 'contents'
      ? mergeMaterialIconSettings(vscodeSettingsSource.contents)
      : undefined;

  const vscodeSettings: ResolvedVscodeSettings | undefined =
    parsedVscodeSettings
      ? {
          ...parsedVscodeSettings,
          detection: {
            kind: vscodeSettingsSource.kind,
            ...(vscodeSettingsSource.kind === 'error'
              ? { message: vscodeSettingsSource.message }
              : {}),
          },
        }
      : undefined;

  const domainFileBindings = result[`${domain}:fileIconBindings`] as
    | IconAssociations
    | undefined;
  const domainFolderBindings = result[`${domain}:folderIconBindings`] as
    | IconAssociations
    | undefined;
  const defaultFileBindings = result['default:fileIconBindings'] as
    | IconAssociations
    | undefined;
  const defaultFolderBindings = result['default:folderIconBindings'] as
    | IconAssociations
    | undefined;

  return {
    iconPack: (result[`${domain}:iconPack`] ??
      vscodeSettings?.iconPack ??
      result['default:iconPack']) as IconPackValue,
    fileBindings: {
      ...defaultFileBindings,
      ...vscodeSettings?.fileAssociations,
      ...domainFileBindings,
    },
    folderBindings: {
      ...defaultFolderBindings,
      ...vscodeSettings?.folderAssociations,
      ...domainFolderBindings,
    },
    folderColor: normalizeFolderColor(
      result[`${domain}:folderColor`] ?? result['default:folderColor']
    ),
    fileColor: normalizeFolderColor(
      result[`${domain}:fileColor`] ?? result['default:fileColor']
    ),
    folderTheme: normalizeFolderTheme(
      result[`${domain}:folderTheme`] ?? result['default:folderTheme']
    ),
    enabled: Boolean(
      result[`${domain}:extEnabled`] ?? result['default:extEnabled']
    ),
    ...(vscodeSettings ? { vscodeSettings } : {}),
  };
}
