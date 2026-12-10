import { Manifest } from 'material-icon-theme';
import Browser from 'webextension-polyfill';
import iconsList from '../icon-list.json';
import { Provider } from '../models';
import { decorateGenericIcon } from './folder-color';
import { FolderTheme } from './folder-theme';

const iconsListTyped = iconsList as Record<string, string>;

export function replaceIconInRow(
  itemRow: HTMLElement,
  provider: Provider,
  manifest: Manifest,
  folderColor?: string,
  fileColor?: string,
  folderTheme: FolderTheme = 'specific'
): void {
  // The text can be a path: a compacted folder row such as
  // `.github/ISSUE_TEMPLATE`, or a file in search results.
  const pathSegments = (
    itemRow.querySelector(provider.selectors.filename)?.textContent ?? ''
  )
    .split('/')
    // when using textContent, it can add multiple types of whitespace,
    // using regex to replace them with a single space,
    // can be used later to transform the filename
    .map((segment) => segment.replace(/\s+/g, ' ').trim());
  let fileName = pathSegments.pop();
  if (!fileName) return;
  const parentFolderNames = pathSegments.filter(Boolean);

  const iconEl = itemRow.querySelector(
    provider.selectors.icon
  ) as HTMLElement | null;
  if (iconEl?.getAttribute('data-material-icons-extension')) return;

  if (!iconEl) return;

  fileName = provider.transformFileName(itemRow, iconEl, fileName);

  replaceIcon(
    iconEl,
    fileName,
    parentFolderNames,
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
  parentFolderNames: string[],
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

  // A compacted row stands for several folders: when the deepest one has no
  // icon of its own, look the icon up by the nearest parent that has one.
  const iconFileName =
    isDir && !customIconName && !isSubmodule && !isSymlink
      ? (findDeepestIconFolder([...parentFolderNames, fileName], manifest) ??
        fileName)
      : fileName;

  const lowerFileName = iconFileName.toLowerCase();
  const fileExtensions: string[] = [];
  if (iconFileName.length <= 255) {
    for (let i = 0; i < iconFileName.length; i += 1) {
      if (iconFileName[i] === '.')
        fileExtensions.push(lowerFileName.slice(i + 1));
    }
  }

  let iconName = customIconName;
  if (!iconName) {
    iconName = lookForMatch(
      iconFileName,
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
      iconFileName,
      fileExtensions,
      isDir,
      manifest
    );
  }

  // If the folder is expanded, use the expanded variant of the icon
  const isExpanded =
    isDir && provider.getIsExpanded?.({ row: itemRow, icon: iconEl });
  if (isExpanded) {
    const expandedName =
      manifest.folderNamesExpanded?.[iconFileName] ??
      manifest.folderNamesExpanded?.[lowerFileName] ??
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

function findDeepestIconFolder(
  folderNames: string[],
  manifest: Manifest
): string | undefined {
  for (let i = folderNames.length - 1; i >= 0; i -= 1) {
    const name = folderNames[i];
    if (
      manifest.folderNames?.[name] ||
      manifest.folderNames?.[name.toLowerCase()]
    )
      return name;
  }
  return undefined;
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
