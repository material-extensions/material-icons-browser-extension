import { Provider } from '../models';

export default function forgejo(): Provider {
  return {
    name: 'forgejo',
    domains: [
      {
        host: 'codeberg.org',
        test: /^codeberg\.org$/,
      },
    ],
    selectors: {
      // Primary Forgejo structure + a fallback for older Gitea-like markup,
      // and the file tree of a pull request's "Files changed" tab
      row: `#repo-files-table .entry, #repo-files-table .repo-file-item,
        .diff-file-tree-items .item-file,
        .diff-file-tree-items .item-directory`,
      filename: `.name a, .repo-file-cell.name a,
        .item-file > .gt-ellipsis, .item-directory > .gt-ellipsis`,
      // In the diff tree, a file's last svg is the change type and a folder's
      // first svg is the chevron: neither may be replaced
      icon: `.name svg, .repo-file-cell.name svg,
        .item-file > svg:first-child,
        .item-directory > svg.octicon-file-directory-fill`,
      // Element by which to detect if the tested domain is Forgejo.
      detect:
        'html[data-theme^="forgejo"], link[href*="theme-forgejo"], meta[name="keywords"][content*="forgejo"]',
    },
    canSelfHost: true,
    isCustom: false,
    getIsLightTheme: () => false,
    getIsDirectory: ({ icon }) =>
      icon.classList.contains('octicon-file-directory-fill'),
    getIsSubmodule: ({ icon }) =>
      icon.classList.contains('octicon-file-submodule'),
    getIsSymlink: ({ icon }) =>
      icon.classList.contains('octicon-file-symlink-file'),
    replaceIcon: (svgEl, newSVG) => {
      svgEl
        .getAttributeNames()
        .forEach(
          (attr) =>
            attr !== 'src' &&
            !/^data-material-icons-extension/.test(attr) &&
            newSVG.setAttribute(attr, svgEl.getAttribute(attr) ?? '')
        );

      svgEl.parentNode?.replaceChild(newSVG, svgEl);
    },
    onAdd: () => {},
    transformFileName: (
      rowEl: HTMLElement,
      _iconEl: HTMLElement,
      fileName: string
    ): string => {
      // try to match the 'Source code (zip)' type of rows in releases page in github.
      if (
        rowEl.querySelector('.archive-link') &&
        fileName.includes('Source code')
      ) {
        return fileName.replace(/\s+\((.*?)\)$/, '.$1');
      }

      return fileName;
    },
  };
}
