import { beforeEach, describe, expect, it, vi } from 'vitest';
import Browser from 'webextension-polyfill';
import { checkPageState, PageState } from './page-state';

const { isPageSupported, checkAccess } = vi.hoisted(() => ({
  isPageSupported: vi.fn(),
  checkAccess: vi.fn(),
}));

vi.mock('./helper', () => ({
  isPageSupported,
}));

vi.mock('./access', () => ({
  checkAccess,
}));

describe('checkPageState', () => {
  const tab = (url?: string) => ({ url }) as Browser.Tabs.Tab;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    undefined,
    '',
    'about:blank',
    'chrome://extensions/',
    'file:///tmp/repository',
  ])('returns NotSupported for non-web tab URLs: %o', async (url) => {
    await expect(
      checkPageState(url === undefined ? undefined : tab(url))
    ).resolves.toBe(PageState.NotSupported);
    expect(isPageSupported).not.toHaveBeenCalled();
    expect(checkAccess).not.toHaveBeenCalled();
  });

  it('checks supported HTTP pages', async () => {
    isPageSupported.mockResolvedValue(true);

    await expect(
      checkPageState(tab('https://github.com/example/repository'))
    ).resolves.toBe(PageState.Supported);

    expect(isPageSupported).toHaveBeenCalledWith('github.com');
  });

  it('checks access only for unsupported HTTP pages', async () => {
    isPageSupported.mockResolvedValue(false);
    checkAccess.mockResolvedValue(false);

    await expect(
      checkPageState(tab('https://example.com/repository'))
    ).resolves.toBe(PageState.AskForAccess);

    expect(checkAccess).toHaveBeenCalledWith(
      tab('https://example.com/repository')
    );
  });
});
