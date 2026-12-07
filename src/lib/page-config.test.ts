import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getResolvedPageConfig } from './page-config';

const mockGet = vi.fn();

vi.mock('webextension-polyfill', () => ({
  default: {
    storage: {
      sync: {
        get: (...args: unknown[]) => mockGet(...args),
      },
    },
  },
}));

describe('page-config', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'location', {
      value: { hostname: 'git.example.local' },
      writable: true,
    });
  });

  it('loads all page config values with a single storage read', async () => {
    mockGet.mockResolvedValue({
      'git.example.local:iconPack': 'angular',
      'default:iconPack': 'react',
      'default:fileIconBindings': {},
      'default:folderIconBindings': {},
      'git.example.local:extEnabled': true,
      'default:extEnabled': true,
    });

    const config = await getResolvedPageConfig('git.example.local');

    expect(config).toEqual({
      iconPack: 'angular',
      fileBindings: {},
      folderBindings: {},
      folderColor: '#90a4ae',
      fileColor: '#90a4ae',
      folderTheme: 'specific',
      enabled: true,
    });
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet).toHaveBeenCalledWith({
      'git.example.local:iconPack': null,
      'default:iconPack': 'react',
      'git.example.local:fileIconBindings': null,
      'default:fileIconBindings': {},
      'git.example.local:folderIconBindings': null,
      'default:folderIconBindings': {},
      'git.example.local:folderColor': null,
      'default:folderColor': '#90a4ae',
      'git.example.local:fileColor': null,
      'default:fileColor': '#90a4ae',
      'git.example.local:folderTheme': null,
      'default:folderTheme': 'specific',
      'git.example.local:extEnabled': null,
      'default:extEnabled': true,
    });
  });

  it('falls back to defaults and resolves disabled state', async () => {
    mockGet.mockResolvedValue({
      'default:iconPack': 'react',
      'default:fileIconBindings': {},
      'default:folderIconBindings': {},
      'git.example.local:extEnabled': false,
      'default:extEnabled': true,
    });

    await expect(getResolvedPageConfig('git.example.local')).resolves.toEqual({
      iconPack: 'react',
      fileBindings: {},
      folderBindings: {},
      folderColor: '#90a4ae',
      fileColor: '#90a4ae',
      folderTheme: 'specific',
      enabled: false,
    });
  });

  it('uses repository .vscode/settings.json values between domain and default config', async () => {
    mockGet.mockResolvedValue({
      'default:iconPack': 'react',
      'default:fileIconBindings': {},
      'default:folderIconBindings': {},
      'git.example.local:extEnabled': true,
      'default:extEnabled': true,
    });

    const config = await getResolvedPageConfig('git.example.local', {
      kind: 'contents',
      contents: [
        `{
        "material-icon-theme.activeIconPack": "vue",
        "material-icon-theme.files.associations": { "*.env": "settings" },
        "material-icon-theme.folders.associations": { "docs": "book" }
      }`,
      ],
    });

    expect(config.iconPack).toBe('vue');
    expect(config.fileBindings).toEqual({
      '*.env': 'settings',
    });
    expect(config.folderBindings).toEqual({
      docs: 'book',
    });
    expect(config.vscodeSettings).toEqual({
      iconPack: 'vue',
      fileAssociations: { '*.env': 'settings' },
      folderAssociations: { docs: 'book' },
      detection: { kind: 'contents' },
    });
  });

  it('keeps domain-level config stronger than repository settings', async () => {
    mockGet.mockResolvedValue({
      'git.example.local:iconPack': 'angular',
      'git.example.local:fileIconBindings': { '*.env': 'lock' },
      'git.example.local:folderIconBindings': { docs: 'src' },
      'default:iconPack': 'react',
      'default:fileIconBindings': {},
      'default:folderIconBindings': {},
      'default:extEnabled': true,
    });

    const config = await getResolvedPageConfig('git.example.local', {
      kind: 'contents',
      contents: [
        `{
        "material-icon-theme.activeIconPack": "vue",
        "material-icon-theme.files.associations": { "*.env": "settings" },
        "material-icon-theme.folders.associations": { "docs": "book" }
      }`,
      ],
    });

    expect(config.iconPack).toBe('angular');
    expect(config.fileBindings).toEqual({ '*.env': 'lock' });
    expect(config.folderBindings).toEqual({ docs: 'src' });
  });

  it('merges bindings by key instead of replacing them wholesale', async () => {
    mockGet.mockResolvedValue({
      'default:fileIconBindings': { '*.ts': 'typescript' },
      'default:folderIconBindings': { src: 'source' },
      'git.example.local:fileIconBindings': { '*.json': 'json' },
      'git.example.local:folderIconBindings': { dist: 'dist' },
      'default:iconPack': 'react',
      'default:extEnabled': true,
    });

    const config = await getResolvedPageConfig('git.example.local', {
      kind: 'contents',
      contents: [
        `{
        "material-icon-theme.files.associations": { "*.env": "settings", "*.json": "yaml" },
        "material-icon-theme.folders.associations": { "docs": "book" }
      }`,
      ],
    });

    expect(config.fileBindings).toEqual({
      '*.ts': 'typescript',
      '*.env': 'settings',
      '*.json': 'json',
    });
    expect(config.folderBindings).toEqual({
      src: 'source',
      docs: 'book',
      dist: 'dist',
    });
  });

  it('lets deeper repository settings override shallower ones per key', async () => {
    mockGet.mockResolvedValue({
      'default:fileIconBindings': {},
      'default:folderIconBindings': {},
      'default:iconPack': 'react',
      'default:extEnabled': true,
    });

    const config = await getResolvedPageConfig('git.example.local', {
      kind: 'contents',
      contents: [
        `{
          "material-icon-theme.activeIconPack": "vue",
          "material-icon-theme.files.associations": { "*.env": "settings" },
          "material-icon-theme.folders.associations": { "docs": "book", "src": "source" }
        }`,
        `{
          "material-icon-theme.activeIconPack": "react",
          "material-icon-theme.folders.associations": { "src": "app" }
        }`,
      ],
    });

    expect(config.iconPack).toBe('react');
    expect(config.fileBindings).toEqual({ '*.env': 'settings' });
    expect(config.folderBindings).toEqual({ docs: 'book', src: 'app' });
  });
});
