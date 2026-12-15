import type { Browser, BrowserContext, BrowserContextOptions, Page, Route } from '@playwright/test';

export interface BrowserSessionOptions {
  locale?: string;
  permissions?: NonNullable<BrowserContextOptions['permissions']>;
  geolocation?: BrowserContextOptions['geolocation'];
  allowedOrigins?: string[];
}

export interface IsolatedBrowserSession {
  context: BrowserContext;
  page: Page;
  close(): Promise<void>;
}

function isLoopback(hostname: string): boolean {
  return hostname === 'localhost'
    || hostname === '127.0.0.1'
    || hostname === '[::1]';
}

export async function createIsolatedBrowserSession(
  browser: Browser,
  options: BrowserSessionOptions = {},
): Promise<IsolatedBrowserSession> {
  const contextOptions: BrowserContextOptions = {
    locale: options.locale ?? 'en-US',
    ...(options.permissions ? { permissions: options.permissions } : {}),
    ...(options.geolocation ? { geolocation: options.geolocation } : {}),
  };
  const allowedOrigins = new Set(options.allowedOrigins);
  const context = await browser.newContext(contextOptions);

  await context.route('**/*', async (route: Route) => {
    const url = new URL(route.request().url());
    const isExternalProvider = url.hostname === 'open-meteo.com'
      || url.hostname.endsWith('.open-meteo.com');
    if (!isExternalProvider && (isLoopback(url.hostname) || allowedOrigins.has(url.origin))) {
      await route.continue();
    } else {
      await route.abort('blockedbyclient');
    }
  });

  try {
    const page = await context.newPage();
    return {
      context,
      page,
      close: () => context.close(),
    };
  } catch (error) {
    await context.close();
    throw error;
  }
}
