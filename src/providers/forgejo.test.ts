import { beforeEach, describe, expect, it, vi } from 'vitest';
import { observePage } from '../lib/replace-icons';
import forgejo from './forgejo';

vi.mock('webextension-polyfill', () => ({
  default: {
    runtime: {
      getURL: (name: string) => `chrome-extension://test-id/${name}`,
    },
  },
}));

vi.mock('../icon-list.json', () => ({
  default: {
    file: 'file.svg',
    folder: 'folder.svg',
    'folder-src': 'folder-src.svg',
    typescript: 'typescript.svg',
  },
}));

describe('Forgejo provider', () => {
  const provider = forgejo();

  it('should have name "forgejo"', () => {
    expect(provider.name).toBe('forgejo');
  });

  describe('domains', () => {
    it('should have codeberg.org as host', () => {
      expect(provider.domains[0].host).toBe('codeberg.org');
    });

    it('should match codeberg.org with test regex', () => {
      expect(provider.domains[0].test.test('codeberg.org')).toBe(true);
    });

    it('should not match other hosts', () => {
      expect(provider.domains[0].test.test('notcodeberg.org')).toBe(false);
    });
  });

  it('should allow self-hosting', () => {
    expect(provider.canSelfHost).toBe(true);
  });

  it('should detect Forgejo-specific markup before Gitea-compatible markup', () => {
    expect(provider.selectors.detect).toBe(
      'html[data-theme^="forgejo"], link[href*="theme-forgejo"], meta[name="keywords"][content*="forgejo"]'
    );
  });

  describe('getIsLightTheme', () => {
    it('should always return false', () => {
      expect(provider.getIsLightTheme()).toBe(false);
    });
  });

  describe('getIsDirectory', () => {
    it('should return true when icon has octicon-file-directory-fill class', () => {
      document.body.innerHTML =
        '<svg class="octicon-file-directory-fill"></svg>';
      const icon = document.querySelector('svg') as unknown as HTMLElement;
      expect(provider.getIsDirectory({ row: document.body, icon })).toBe(true);
    });

    it('should return false when icon lacks directory class', () => {
      document.body.innerHTML = '<svg class="octicon-file"></svg>';
      const icon = document.querySelector('svg') as unknown as HTMLElement;
      expect(provider.getIsDirectory({ row: document.body, icon })).toBe(false);
    });
  });

  describe('getIsSubmodule', () => {
    it('should return true when icon has octicon-file-submodule class', () => {
      document.body.innerHTML = '<svg class="octicon-file-submodule"></svg>';
      const icon = document.querySelector('svg') as unknown as HTMLElement;
      expect(provider.getIsSubmodule({ row: document.body, icon })).toBe(true);
    });

    it('should return false when icon lacks submodule class', () => {
      document.body.innerHTML = '<svg class="octicon-file"></svg>';
      const icon = document.querySelector('svg') as unknown as HTMLElement;
      expect(provider.getIsSubmodule({ row: document.body, icon })).toBe(false);
    });
  });

  describe('getIsSymlink', () => {
    it('should return true when icon has octicon-file-symlink-file class', () => {
      document.body.innerHTML = '<svg class="octicon-file-symlink-file"></svg>';
      const icon = document.querySelector('svg') as unknown as HTMLElement;
      expect(provider.getIsSymlink({ row: document.body, icon })).toBe(true);
    });

    it('should return false when icon lacks symlink class', () => {
      document.body.innerHTML = '<svg class="octicon-file"></svg>';
      const icon = document.querySelector('svg') as unknown as HTMLElement;
      expect(provider.getIsSymlink({ row: document.body, icon })).toBe(false);
    });
  });

  describe('pull request diff file tree', () => {
    const iconName = 'data-material-icons-extension-iconname';

    beforeEach(() => {
      document.body.innerHTML = `
        <div class="diff-file-tree-items">
          <div class="item-directory" title="src">
            <svg class="svg octicon-chevron-down"></svg>
            <svg class="svg text primary octicon-file-directory-fill"></svg>
            <span class="gt-ellipsis">src</span>
          </div>
          <div class="sub-items">
            <a class="item-file" title="index.ts">
              <svg class="svg octicon-file"></svg>
              <span class="gt-ellipsis tw-flex-1">index.ts</span>
              <svg class="svg octicon-diff-modified text yellow"></svg>
            </a>
          </div>
        </div>
      `;
    });

    it('should replace only the file and folder icons', () => {
      observePage(forgejo(), 'react');

      const directory = document.querySelector('.item-directory') as Element;
      const file = document.querySelector('.item-file') as Element;
      expect(directory.children[1].getAttribute(iconName)).toBe(
        'folder-src.svg'
      );
      expect(file.firstElementChild?.getAttribute(iconName)).toBe(
        'typescript.svg'
      );
      expect(directory.querySelector('.octicon-chevron-down')?.tagName).toBe(
        'svg'
      );
      expect(file.querySelector('.octicon-diff-modified')?.tagName).toBe('svg');
    });

    it('should leave the change type icon alone when a row changes', async () => {
      observePage(forgejo(), 'react');

      const file = document.querySelector('.item-file') as Element;
      file.classList.add('selected');
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(file.querySelector('.octicon-diff-modified')?.tagName).toBe('svg');
      expect(file.querySelectorAll(`[${iconName}]`)).toHaveLength(1);
    });
  });

  describe('replaceIcon', () => {
    beforeEach(() => {
      document.body.innerHTML = '';
    });

    it('should copy attributes except src and data-material-icons-extension-*', () => {
      document.body.innerHTML =
        '<div><svg class="octicon" viewBox="0 0 16 16" width="16" height="16"></svg></div>';
      const svgEl = document.querySelector('svg') as unknown as HTMLElement;
      const newSVG = document.createElement('svg') as unknown as HTMLElement;
      newSVG.setAttribute('src', 'icon.svg');
      newSVG.setAttribute('data-material-icons-extension', 'icon');
      newSVG.setAttribute(
        'data-material-icons-extension-iconname',
        'typescript.svg'
      );

      provider.replaceIcon(svgEl, newSVG);

      expect(newSVG.getAttribute('class')).toBe('octicon');
      expect(newSVG.getAttribute('viewBox')).toBe('0 0 16 16');
      expect(newSVG.getAttribute('width')).toBe('16');
      expect(newSVG.getAttribute('height')).toBe('16');
    });

    it('should not copy src attribute to newSVG', () => {
      document.body.innerHTML =
        '<div><svg src="old.svg" class="octicon"></svg></div>';
      const svgEl = document.querySelector('svg') as unknown as HTMLElement;
      const newSVG = document.createElement('svg') as unknown as HTMLElement;

      provider.replaceIcon(svgEl, newSVG);

      expect(newSVG.getAttribute('src')).toBeNull();
    });

    it('should not copy data-material-icons-extension-* attributes to newSVG', () => {
      document.body.innerHTML =
        '<div><svg data-material-icons-extension="icon" data-material-icons-extension-iconname="old.svg" class="octicon"></svg></div>';
      const svgEl = document.querySelector('svg') as unknown as HTMLElement;
      const newSVG = document.createElement('svg') as unknown as HTMLElement;

      provider.replaceIcon(svgEl, newSVG);

      expect(newSVG.getAttribute('data-material-icons-extension')).toBeNull();
      expect(
        newSVG.getAttribute('data-material-icons-extension-iconname')
      ).toBeNull();
      expect(newSVG.getAttribute('class')).toBe('octicon');
    });

    it('should replace element in DOM via parentNode.replaceChild', () => {
      document.body.innerHTML =
        '<div class="container"><svg class="octicon"></svg></div>';
      const container = document.querySelector('.container') as HTMLElement;
      const svgEl = document.querySelector('svg') as unknown as HTMLElement;
      const newSVG = document.createElement('svg') as unknown as HTMLElement;

      provider.replaceIcon(svgEl, newSVG);

      expect(container.contains(newSVG)).toBe(true);
      expect(container.contains(svgEl)).toBe(false);
    });
  });

  describe('transformFileName', () => {
    it('should pass through normal filenames unchanged', () => {
      const row = document.createElement('div');
      const icon = document.createElement('svg');
      expect(provider.transformFileName(row, icon, 'index.ts')).toBe(
        'index.ts'
      );
    });

    it('should transform Source code archive names when row has .archive-link', () => {
      const row = document.createElement('div');
      row.innerHTML = '<a class="archive-link" href="#"></a>';
      const icon = document.createElement('svg');
      expect(provider.transformFileName(row, icon, 'Source code (zip)')).toBe(
        'Source code.zip'
      );
    });

    it('should not transform Source code names without .archive-link', () => {
      const row = document.createElement('div');
      const icon = document.createElement('svg');
      expect(provider.transformFileName(row, icon, 'Source code (zip)')).toBe(
        'Source code (zip)'
      );
    });
  });
});
