import Browser from 'webextension-polyfill';
import { checkAccess } from './access';
import { isPageSupported } from './helper';

export enum PageState {
  Supported,
  NotSupported,
  AskForAccess,
  HasAccess,
}

export const checkPageState = async (tab?: Browser.Tabs.Tab) => {
  const pageUrl = tab?.url;
  if (!pageUrl || !/^https?:\/\//i.test(pageUrl)) {
    return PageState.NotSupported;
  }

  const domain = new URL(pageUrl).host;
  const supported = await isPageSupported(domain);
  if (supported) return PageState.Supported;

  const access = await checkAccess(tab);
  if (access === false) {
    return PageState.AskForAccess;
  } else {
    return PageState.HasAccess;
  }
};
