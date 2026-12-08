import { test as base, expect } from '@playwright/test';
import {
  createIsolatedBrowserSession,
  type BrowserSessionOptions,
  type IsolatedBrowserSession,
} from '../src/browser-session';

interface EndToEndFixtures {
  session: IsolatedBrowserSession;
  sessionOptions: BrowserSessionOptions;
}

export const test = base.extend<EndToEndFixtures>({
  sessionOptions: [{
    locale: 'en-US',
    permissions: [],
    geolocation: { latitude: 0, longitude: 0 },
  }, { option: true }],
  session: async ({ browser, sessionOptions }, use) => {
    const session = await createIsolatedBrowserSession(browser, sessionOptions);
    try {
      await use(session);
    } finally {
      await session.close();
    }
  },
});

export { expect };
