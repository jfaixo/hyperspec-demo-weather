import { describe, expect, it, vi } from 'vitest';
import type { Browser, BrowserContext, Page, Route } from '@playwright/test';
import { createIsolatedBrowserSession } from '../../src/browser-session';

describe('createIsolatedBrowserSession', () => {
  function createBrowserHarness() {
    let routeHandler: ((route: Route) => Promise<void>) | undefined;
    const page = { close: vi.fn(async () => {}) } as unknown as Page;
    const context = {
      newPage: vi.fn(async () => page),
      route: vi.fn(async (_url: string, handler: (route: Route) => Promise<void>) => {
        routeHandler = handler;
      }),
      close: vi.fn(async () => {}),
      grantPermissions: vi.fn(async () => {}),
      clearCookies: vi.fn(async () => {}),
    } as unknown as BrowserContext;
    const browser = {
      newContext: vi.fn(async () => context),
    } as unknown as Browser;

    return { browser, context, page, routeHandler: () => routeHandler };
  }

  it('creates a fresh page with the requested locale, permissions, and geolocation', async () => {
    const harness = createBrowserHarness();

    const session = await createIsolatedBrowserSession(harness.browser, {
      locale: 'fr-FR',
      permissions: ['geolocation'],
      geolocation: { latitude: 48.8566, longitude: 2.3522 },
      allowedOrigins: ['http://127.0.0.1:4321'],
    });

    expect(harness.browser.newContext).toHaveBeenCalledWith({
      locale: 'fr-FR',
      permissions: ['geolocation'],
      geolocation: { latitude: 48.8566, longitude: 2.3522 },
    });
    expect(harness.context.route).toHaveBeenCalledWith('**/*', expect.any(Function));
    expect(session.page).toBe(harness.page);
    await session.close();
    expect(harness.context.close).toHaveBeenCalledOnce();
  });

  it('blocks external and direct Open-Meteo requests while allowing configured local origins', async () => {
    const harness = createBrowserHarness();
    await createIsolatedBrowserSession(harness.browser, {
      allowedOrigins: [
        'http://127.0.0.1:4321',
        'https://allowed.example',
        'https://api.open-meteo.com',
        'https://open-meteo.com',
      ],
    });
    const handler = harness.routeHandler();
    if (!handler) throw new Error('Expected request routing to be installed');

    const localRoute = { request: () => ({ url: () => 'http://127.0.0.1:4321/' }), continue: vi.fn(), abort: vi.fn() };
    const providerRoute = { request: () => ({ url: () => 'https://api.open-meteo.com/v1/forecast' }), continue: vi.fn(), abort: vi.fn() };
    const rootProviderRoute = { request: () => ({ url: () => 'https://open-meteo.com/' }), continue: vi.fn(), abort: vi.fn() };
    const geocodingRoute = { request: () => ({ url: () => 'https://geocoding-api.open-meteo.com/v1/search' }), continue: vi.fn(), abort: vi.fn() };
    const otherExternalRoute = { request: () => ({ url: () => 'https://example.com/' }), continue: vi.fn(), abort: vi.fn() };
    const localhostRoute = { request: () => ({ url: () => 'http://localhost:4321/' }), continue: vi.fn(), abort: vi.fn() };
    const ipv6Route = { request: () => ({ url: () => 'http://[::1]:4321/' }), continue: vi.fn(), abort: vi.fn() };
    const configuredExternalRoute = { request: () => ({ url: () => 'https://allowed.example/' }), continue: vi.fn(), abort: vi.fn() };

    await handler(localRoute as unknown as Route);
    await handler(providerRoute as unknown as Route);
    await handler(rootProviderRoute as unknown as Route);
    await handler(geocodingRoute as unknown as Route);
    await handler(otherExternalRoute as unknown as Route);
    await handler(localhostRoute as unknown as Route);
    await handler(ipv6Route as unknown as Route);
    await handler(configuredExternalRoute as unknown as Route);

    expect(localRoute.continue).toHaveBeenCalledOnce();
    expect(localhostRoute.continue).toHaveBeenCalledOnce();
    expect(ipv6Route.continue).toHaveBeenCalledOnce();
    expect(configuredExternalRoute.continue).toHaveBeenCalledOnce();
    expect(providerRoute.abort).toHaveBeenCalledOnce();
    expect(providerRoute.abort).toHaveBeenCalledWith('blockedbyclient');
    expect(rootProviderRoute.abort).toHaveBeenCalledWith('blockedbyclient');
    expect(geocodingRoute.abort).toHaveBeenCalledOnce();
    expect(otherExternalRoute.abort).toHaveBeenCalledOnce();
    expect(otherExternalRoute.abort).toHaveBeenCalledWith('blockedbyclient');
  });

  it('uses an isolated English context and denies permissions by default', async () => {
    const harness = createBrowserHarness();

    await createIsolatedBrowserSession(harness.browser);

    expect(harness.browser.newContext).toHaveBeenCalledWith({ locale: 'en-US' });
    const handler = harness.routeHandler();
    if (!handler) throw new Error('Expected request routing to be installed');
    const loopback = { request: () => ({ url: () => 'http://127.0.0.1:4321/' }), continue: vi.fn(), abort: vi.fn() };
    const external = { request: () => ({ url: () => 'https://example.com/' }), continue: vi.fn(), abort: vi.fn() };
    await handler(loopback as unknown as Route);
    await handler(external as unknown as Route);
    expect(loopback.continue).toHaveBeenCalledOnce();
    expect(external.abort).toHaveBeenCalledWith('blockedbyclient');
  });

  it('closes the context and rethrows when a fresh page cannot be created', async () => {
    const harness = createBrowserHarness();
    vi.mocked(harness.context.newPage).mockRejectedValueOnce(new Error('page unavailable'));

    await expect(createIsolatedBrowserSession(harness.browser)).rejects.toThrow('page unavailable');
    expect(harness.context.close).toHaveBeenCalledOnce();
  });
});
