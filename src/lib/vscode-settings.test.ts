import { describe, expect, it } from 'vitest';
import {
  extractMaterialIconSettings,
  mergeMaterialIconSettings,
  parseVscodeSettings,
} from './vscode-settings';

describe('parseVscodeSettings', () => {
  it('parses JSONC comments and trailing commas', () => {
    const settings = parseVscodeSettings(`{
      // project conventions
      "editor.tabSize": 2,
      "material-icon-theme.activeIconPack": "vue",
      "material-icon-theme.files.associations": { "https://example.com/*": "http" },
    }`);

    expect(settings?.['material-icon-theme.activeIconPack']).toBe('vue');
    expect(settings?.['material-icon-theme.files.associations']).toEqual({
      'https://example.com/*': 'http',
    });
  });

  it('parses VS Code style settings with comments and trailing commas', () => {
    const settings = parseVscodeSettings(`{
      // VS Code workspace settings
      "material-icon-theme.activeIconPack": "vue",
      /* Keep config files visually distinct */
      "material-icon-theme.files.associations": {
        "*.env": "settings", // config files
        "https://example.com/a,b": "http",
      },
      "material-icon-theme.folders.associations": {
        "docs": "book",
      },
    }`);

    expect(settings?.['material-icon-theme.activeIconPack']).toBe('vue');
    expect(settings?.['material-icon-theme.files.associations']).toEqual({
      '*.env': 'settings',
      'https://example.com/a,b': 'http',
    });
    expect(settings?.['material-icon-theme.folders.associations']).toEqual({
      docs: 'book',
    });
  });

  it('does not treat comment markers inside strings as comments', () => {
    const settings = parseVscodeSettings(`{
      "material-icon-theme.files.associations": { "*.ts": "typescript // not a comment" }
    }`);

    expect(settings?.['material-icon-theme.files.associations']).toEqual({
      '*.ts': 'typescript // not a comment',
    });
  });

  it('returns undefined for invalid or non-object JSON', () => {
    expect(parseVscodeSettings('{')).toBeUndefined();
    expect(parseVscodeSettings('[]')).toBeUndefined();
  });

  it('accepts a UTF-8 byte order mark', () => {
    const settings = parseVscodeSettings(
      '\uFEFF{"material-icon-theme.activeIconPack": "vue"}'
    );

    expect(settings?.['material-icon-theme.activeIconPack']).toBe('vue');
  });

  it('keeps single quotes inside values intact', () => {
    const settings = parseVscodeSettings(
      '{"material-icon-theme.files.associations": { "*.ts": "don\'t // change" }}'
    );

    expect(settings?.['material-icon-theme.files.associations']).toEqual({
      '*.ts': "don't // change",
    });
  });
});

describe('extractMaterialIconSettings', () => {
  it('extracts all supported material icon theme fields', () => {
    expect(
      extractMaterialIconSettings(`{
        "material-icon-theme.activeIconPack": "vue",
        "material-icon-theme.files.associations": {
          "*.env": "settings",
          "custom.ts": "typescript",
          "invalid": 1
        },
        "material-icon-theme.folders.associations": {
          "src": "source",
          "docs": "book"
        }
      }`)
    ).toEqual({
      iconPack: 'vue',
      fileAssociations: {
        '*.env': 'settings',
        'custom.ts': 'typescript',
      },
      folderAssociations: {
        src: 'source',
        docs: 'book',
      },
    });
  });

  it('ignores unknown icon packs and empty associations', () => {
    expect(
      extractMaterialIconSettings(`{
        "material-icon-theme.activeIconPack": "unknown-pack",
        "material-icon-theme.files.associations": {},
        "material-icon-theme.folders.associations": []
      }`)
    ).toBeUndefined();
  });

  it('returns undefined when no material icon theme fields are present', () => {
    expect(
      extractMaterialIconSettings('{"editor.tabSize": 2}')
    ).toBeUndefined();
  });
});

describe('mergeMaterialIconSettings', () => {
  it('merges settings from root to current directory', () => {
    expect(
      mergeMaterialIconSettings([
        `{
          "material-icon-theme.activeIconPack": "vue",
          "material-icon-theme.files.associations": { "*.env": "settings" },
          "material-icon-theme.folders.associations": { "docs": "book", "src": "source" }
        }`,
        `{
          "material-icon-theme.folders.associations": { "src": "app" }
        }`,
      ])
    ).toEqual({
      iconPack: 'vue',
      fileAssociations: { '*.env': 'settings' },
      folderAssociations: { docs: 'book', src: 'app' },
    });
  });

  it('keeps shallower settings when deeper ones have no material fields', () => {
    expect(
      mergeMaterialIconSettings([
        '{"material-icon-theme.folders.associations": {"docs": "book"}}',
        '{"ets.sdkPath": ""}',
      ])
    ).toEqual({
      iconPack: undefined,
      fileAssociations: {},
      folderAssociations: { docs: 'book' },
    });
  });

  it('returns undefined when no settings contain material icon fields', () => {
    expect(
      mergeMaterialIconSettings([
        '{"editor.tabSize": 2}',
        '{"ets.sdkPath": ""}',
      ])
    ).toBeUndefined();
  });
});
