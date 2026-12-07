import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Provider } from '../models';
import github from '../providers/github';
import gitlab from '../providers/gitlab';
import { detectVscodeSettings } from './repository-settings';

vi.mock('webextension-polyfill', () => ({
  default: {
    runtime: {
      getURL: () => 'chrome-extension://test-id/',
    },
  },
}));

const settings = `{
  "material-icon-theme.activeIconPack": "vue",
  "material-icon-theme.files.associations": { "*.env": "settings" }
}`;

function createResponse(
  body: string,
  options: { ok?: boolean; status?: number; contentType?: string } = {}
): Response {
  return {
    ok: options.ok ?? true,
    status: options.status ?? 200,
    headers: new Headers({
      'content-type': options.contentType ?? 'text/plain; charset=utf-8',
    }),
    text: () => Promise.resolve(body),
  } as Response;
}

describe('provider repository settings URLs', () => {
  it('builds raw GitHub URL groups from the current directory to the repository root', () => {
    expect(
      github().getRepositorySettingsUrlGroups?.(
        'https://github.com/material-extensions/vscode-material-icon-theme/tree/main/src'
      )
    ).toEqual([
      [
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/HEAD/src/.vscode/settings.json',
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/main/src/.vscode/settings.json',
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/master/src/.vscode/settings.json',
      ],
      [
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/HEAD/.vscode/settings.json',
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/main/.vscode/settings.json',
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/master/.vscode/settings.json',
      ],
    ]);
  });

  it('builds a GitLab raw URL group from a repository page', () => {
    expect(
      gitlab().getRepositorySettingsUrlGroups?.(
        'https://gitlab.com/gitlab-org/gitlab-runner/-/tree/main'
      )
    ).toEqual([
      [
        'https://gitlab.com/api/v4/projects/gitlab-org%2Fgitlab-runner/repository/files/.vscode%2Fsettings.json/raw?ref=HEAD',
      ],
    ]);
  });

  it('ignores non-repository pages', () => {
    expect(
      github().getRepositorySettingsUrlGroups?.('https://github.com/')
    ).toEqual([]);
    expect(
      gitlab().getRepositorySettingsUrlGroups?.('https://gitlab.com/')
    ).toEqual([]);
  });

  it('prefers the current folder settings for nested folder pages', () => {
    const groups =
      github().getRepositorySettingsUrlGroups?.(
        'https://github.com/material-extensions/vscode-material-icon-theme/tree/main/src/core'
      ) ?? [];

    expect(groups).toEqual([
      [
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/HEAD/src/core/.vscode/settings.json',
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/main/src/core/.vscode/settings.json',
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/master/src/core/.vscode/settings.json',
      ],
      [
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/HEAD/src/.vscode/settings.json',
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/main/src/.vscode/settings.json',
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/master/src/.vscode/settings.json',
      ],
      [
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/HEAD/.vscode/settings.json',
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/main/.vscode/settings.json',
        'https://raw.githubusercontent.com/material-extensions/vscode-material-icon-theme/master/.vscode/settings.json',
      ],
    ]);
  });
});

describe('detectVscodeSettings', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'location', {
      value: {
        href: 'https://github.com/material-extensions/vscode-material-icon-theme',
      },
      writable: true,
    });
  });

  it('reads raw GitHub settings content as a root-to-current list', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(createResponse(settings));

    await expect(
      detectVscodeSettings(
        github(),
        'https://github.com/material-extensions/vscode-material-icon-theme',
        fetchImpl as unknown as typeof fetch
      )
    ).resolves.toEqual({ kind: 'contents', contents: [settings] });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('tries the next ref when the default ref is missing', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createResponse('', { ok: false, status: 404 }))
      .mockResolvedValueOnce(createResponse(settings));

    const result = await detectVscodeSettings(
      github(),
      'https://github.com/material-extensions/vscode-material-icon-theme',
      fetchImpl as unknown as typeof fetch
    );

    expect(result).toEqual({ kind: 'contents', contents: [settings] });
    expect(fetchImpl.mock.calls[1][0]).toContain('/main/');
  });

  it('ignores HTML responses and missing settings', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      createResponse('<html>Not Found</html>', {
        contentType: 'text/html; charset=utf-8',
      })
    );

    await expect(
      detectVscodeSettings(
        github(),
        'https://github.com/material-extensions/vscode-material-icon-theme',
        fetchImpl as unknown as typeof fetch
      )
    ).resolves.toEqual({ kind: 'none' });
  });

  it('returns none when the provider has no settings URL', async () => {
    const provider = {
      ...github(),
      getRepositorySettingsUrlGroups: undefined,
    } as Provider;
    const fetchImpl = vi.fn();

    await expect(
      detectVscodeSettings(
        provider,
        'https://github.com/material-extensions/vscode-material-icon-theme',
        fetchImpl as unknown as typeof fetch
      )
    ).resolves.toEqual({ kind: 'none' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports network failures without throwing', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('offline'));

    await expect(
      detectVscodeSettings(
        github(),
        'https://github.com/material-extensions/vscode-material-icon-theme',
        fetchImpl as unknown as typeof fetch
      )
    ).resolves.toEqual({ kind: 'error', message: 'offline' });
  });

  it('aborts detection after the timeout', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new Error('aborted'));
          });
        })
    );

    const result = await detectVscodeSettings(
      github(),
      'https://github.com/material-extensions/vscode-material-icon-theme',
      fetchImpl as unknown as typeof fetch,
      1
    );

    expect(result.kind).toBe('error');
  });
});
