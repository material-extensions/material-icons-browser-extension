import Browser from 'webextension-polyfill';
import { Provider } from '../models';
import { parseVscodeSettings, VscodeSettingsSource } from './vscode-settings';

const DETECTION_TIMEOUT_MS = 4000;

async function readResponseText(response: Response): Promise<string> {
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return response.text();
}

function isSettingsResponse(response: Response): boolean {
  const contentType = response.headers.get('content-type') ?? '';
  return !contentType.includes('text/html');
}

export async function detectVscodeSettings(
  provider: Provider,
  href: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = DETECTION_TIMEOUT_MS
): Promise<VscodeSettingsSource> {
  const groups = provider.getRepositorySettingsUrlGroups?.(href) ?? [];
  if (groups.length === 0) return { kind: 'none' };

  try {
    const contents: string[] = [];
    let failed = false;

    for (const group of groups) {
      let groupContents: string | undefined;

      for (const url of group) {
        const response = await fetchImpl(url, {
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok || !isSettingsResponse(response)) continue;

        try {
          groupContents = await readResponseText(response);
          break;
        } catch {
          // Try the next URL/ref when a response is not readable settings content.
        }
      }

      if (groupContents === undefined) continue;
      if (!parseVscodeSettings(groupContents)) failed = true;
      contents.push(groupContents);
    }

    if (contents.length === 0) {
      return failed
        ? { kind: 'error', message: 'Unreadable settings content' }
        : { kind: 'none' };
    }

    return { kind: 'contents', contents: contents.reverse() };
  } catch (error) {
    return {
      kind: 'error',
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function detectCurrentPageVscodeSettings(
  provider: Provider,
  fetchImpl: typeof fetch = fetch
): Promise<VscodeSettingsSource> {
  if (Browser.runtime.getURL('').startsWith('safari-web-extension:')) {
    return { kind: 'none' };
  }

  return detectVscodeSettings(provider, window.location.href, fetchImpl);
}
