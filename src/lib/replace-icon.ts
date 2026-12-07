import { Manifest } from 'material-icon-theme';
import Browser from 'webextension-polyfill';
import iconsList from '../icon-list.json';
import { Provider } from '../models';
import { decorateGenericIcon } from './folder-color';
import { FolderTheme } from './folder-theme';

const iconsListTyped = iconsList as Record<string, string>;
const extensionBaseUrl = Browser.runtime.getURL('');
const extensionOrigin = extensionBaseUrl.replace(/\/$/, '');
const extensionUrlPattern = /(?:chrome|moz|safari-web)-extension:\/\/[^/"']+/i;

function isForeignIcon(iconEl: HTMLElement): boolean {
  const references = [
    iconEl.getAttribute('src') ?? '',
    iconEl.style.backgroundImage,
    iconEl.style.background,
  ].join(' ');
  const matchedOrigin = references.match(extensionUrlPattern)?.[0];
  return Boolean(matchedOrigin && matchedOrigin !== extensionOrigin);
}

export function replaceIconInRow(
  itemRow: HTMLElement,
  provider: Provider,
  manifest: Manifest,
  folderColor?: string,
  fileColor?: string,
  folderTheme: FolderTheme = 'specific'
): void {
  let fileName = itemRow
    .querySelector(provider.selectors.filename)
    ?.textContent // get the last folder for the icon
    ?.split('/')
    .reverse()[0]
    // when using textContent, it can add multiple types of whitespace,
    // using regex to replace them with a single space,
    // can be used later to transform the filename
    .replace(/\s+/g, ' ')
    .trim();
  if (!fileName) return;

  const iconEl = itemRow.querySelector(
    provider.selectors.icon
  ) as HTMLElement | null;
  if (
    iconEl?.getAttribute('data-material-icons-extension') &&
    !isForeignIcon(iconEl)
  ) {
    return;
  }

  if (!iconEl) return;

  fileName = provider.transformFileName(itemRow, iconEl, fileName);

  replaceIcon(
    iconEl,
    fileName,
    itemRow,
    provider,
    manifest,
    folderColor,
    fileColor,
    folderTheme
  );
}

function replaceIcon(
  iconEl: HTMLElement,
  fileName: string,
  itemRow: HTMLElement,
  provider: Provider,
  manifest: Manifest,
  folderColor?: string,
  fileColor?: string,
  folderTheme: FolderTheme = 'specific'
): void {
  const isDir = provider.getIsDirectory({ row: itemRow, icon: iconEl });
  const isSubmodule = provider.getIsSubmodule({ row: itemRow, icon: iconEl });
  const isSymlink = provider.getIsSymlink({ row: itemRow, icon: iconEl });

  // Check for customMappings and use the first matching mapping's iconName
  let customIconName: string | undefined;
  if (provider.customMappings) {
    for (const mapping of provider.customMappings) {
      if (mapping.match({ row: itemRow, icon: iconEl })) {
        customIconName = mapping.iconName;
        break;
      }
    }
  }

  const lowerFileName = fileName.toLowerCase();
  const fileExtensions: string[] = [];
  if (fileName.length <= 255) {
    for (let i = 0; i < fileName.length; i += 1) {
      if (fileName[i] === '.') fileExtensions.push(lowerFileName.slice(i + 1));
    }
  }

  let iconName = customIconName;
  if (!iconName) {
    iconName = lookForMatch(
      fileName,
      lowerFileName,
      fileExtensions,
      isDir,
      isSubmodule,
      isSymlink,
      manifest
    );
  }

  const isLightTheme = provider.getIsLightTheme();
  if (isLightTheme) {
    iconName = lookForLightMatch(
      iconName,
      fileName,
      fileExtensions,
      isDir,
      manifest
    );
  }

  // If the folder is expanded, use the expanded variant of the icon
  const isExpanded =
    isDir && provider.getIsExpanded?.({ row: itemRow, icon: iconEl });
  if (isExpanded) {
    const lowerFN = fileName.toLowerCase();
    const expandedName =
      manifest.folderNamesExpanded?.[fileName] ??
      manifest.folderNamesExpanded?.[lowerFN] ??
      `${iconName}-open`;
    iconName = expandedName;
  }

  // get correct icon name from icon list
  iconName =
    iconsListTyped[iconName] ??
    (isDir ? (isExpanded ? 'folder-open.svg' : 'folder.svg') : 'file.svg');

  const specificIconName = iconName;
  const isSpecialFolder = isSubmodule || isSymlink;
  if (isDir && folderTheme === 'classic' && !isSpecialFolder) {
    iconName = isExpanded ? 'folder-open.svg' : 'folder.svg';
  }

  replaceElementWithIcon(
    iconEl,
    iconName,
    fileName,
    provider,
    folderColor,
    fileColor,
    isDir
      ? {
          specificIconName,
          isExpanded: Boolean(isExpanded),
          isSpecialFolder,
        }
      : undefined
  );
}

export type FolderIconMetadata = {
  specificIconName: string;
  isExpanded: boolean;
  isSpecialFolder: boolean;
};

export function replaceElementWithIcon(
  iconEl: HTMLElement,
  iconName: string,
  fileName: string,
  provider: Provider,
  folderColor?: string,
  fileColor?: string,
  folderMetadata?: FolderIconMetadata
): void {
  const newSVG = document.createElement('img');
  newSVG.setAttribute('data-material-icons-extension', 'icon');
  newSVG.setAttribute('data-material-icons-extension-iconname', iconName ?? '');
  newSVG.setAttribute('data-material-icons-extension-filename', fileName);
  if (folderMetadata) {
    newSVG.setAttribute('data-material-icons-extension-directory', 'true');
    newSVG.setAttribute(
      'data-material-icons-extension-specific-iconname',
      folderMetadata.specificIconName
    );
    newSVG.setAttribute(
      'data-material-icons-extension-expanded',
      String(folderMetadata.isExpanded)
    );
    newSVG.setAttribute(
      'data-material-icons-extension-special-folder',
      String(folderMetadata.isSpecialFolder)
    );
  }
  decorateGenericIcon(newSVG, iconName, folderColor, fileColor);

  if (!isSafari) {
    newSVG.src = Browser.runtime.getURL(iconName);
    provider.replaceIcon(iconEl, newSVG);
    return;
  }

  iconEl.setAttribute('data-material-icons-extension-pending', iconName);
  getIconDataUrl(iconName).then((url) => {
    // a newer icon may have been requested for this element in the meantime
    const pending = iconEl.getAttribute(
      'data-material-icons-extension-pending'
    );
    if (!url || pending !== iconName) return;
    newSVG.src = url;
    provider.replaceIcon(iconEl, newSVG);
  });
}

// Safari applies the page's CSP (img-src) to extension URLs, so icons are
// inlined as data: URLs read by the background script.
const isSafari = Browser.runtime.getURL('').startsWith('safari-web-extension:');
const dataUrls = new Map<string, Promise<string | undefined>>();

function getIconDataUrl(iconName: string): Promise<string | undefined> {
  let url = dataUrls.get(iconName);
  if (!url) {
    url = Browser.runtime.sendMessage({ cmd: 'getIconDataUrl', iconName }).then(
      (res) => res as string | undefined,
      () => {
        dataUrls.delete(iconName); // retry on the next row; the original icon stays meanwhile
        return undefined;
      }
    );
    dataUrls.set(iconName, url);
  }
  return url;
}

function lookForMatch(
  fileName: string,
  lowerFileName: string,
  fileExtensions: string[],
  isDir: boolean,
  isSubmodule: boolean,
  isSymlink: boolean,
  manifest: Manifest
): string {
  if (isSubmodule) return 'folder-git';
  if (isSymlink) return 'folder-symlink';

  if (!isDir) {
    if (manifest.fileNames?.[fileName]) return manifest.fileNames?.[fileName];
    if (manifest.fileNames?.[lowerFileName])
      return manifest.fileNames?.[lowerFileName];

    for (const ext of fileExtensions) {
      if (manifest.fileExtensions?.[ext]) return manifest.fileExtensions?.[ext];
      if (manifest.languageIds?.[ext]) return manifest.languageIds?.[ext];
    }

    return 'file';
  }

  if (manifest.folderNames?.[fileName]) return manifest.folderNames?.[fileName];
  if (manifest.folderNames?.[lowerFileName])
    return manifest.folderNames?.[lowerFileName];

  return 'folder';
}

function lookForLightMatch(
  iconName: string,
  fileName: string,
  fileExtensions: string[],
  isDir: boolean,
  manifest: Manifest
): string {
  if (manifest.light?.fileNames?.[fileName] && !isDir)
    return manifest.light?.fileNames?.[fileName];
  if (manifest.light?.folderNames?.[fileName] && isDir)
    return manifest.light?.folderNames?.[fileName];

  for (const ext of fileExtensions) {
    if (manifest.light?.fileExtensions?.[ext] && !isDir)
      return manifest.light?.fileExtensions?.[ext];
  }

  return iconName;
}
