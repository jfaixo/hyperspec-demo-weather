import { EventEmitter } from 'node:events';
import { spawn, type ChildProcess } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  startTestHarness,
  type HarnessAdapters,
} from '../../src/test-harness';

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return { ...actual, spawn: vi.fn() };
});

describe('startTestHarness', () => {
  function createChildProcess(options: {
    pid?: number;
    exitCode?: number | null;
    signalCode?: NodeJS.Signals | null;
    kill?: (signal: NodeJS.Signals) => boolean;
    event?: 'spawn' | 'error';
  } = {}): ChildProcess {
    const child = new EventEmitter() as ChildProcess;
    Object.assign(child, {
      pid: options.pid,
      exitCode: options.exitCode ?? null,
      signalCode: options.signalCode ?? null,
      kill: vi.fn(options.kill ?? (() => true)),
    });
    vi.mocked(spawn).mockImplementation(() => {
      queueMicrotask(() => {
        if (options.event === 'error') child.emit('error', new Error('spawn denied'));
        else child.emit('spawn');
      });
      return child;
    });
    return child;
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function startDefaultHarness(appUrl = 'http://127.0.0.1:4321') {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 400 })));
    return startTestHarness({ appUrl, readinessTimeoutMs: 0 });
  }

  function createAdapters(readiness: Array<Response | Error> = [new Response(null, { status: 400 })]) {
    const stopStub = vi.fn(async () => {});
    const stopApp = vi.fn(async () => {});
    const startStub = vi.fn(async () => ({
      geocodingUrl: 'http://127.0.0.1:4310/v1/search',
      weatherUrl: 'http://127.0.0.1:4310/v1/forecast',
      stop: stopStub,
    }));
    const launchApp = vi.fn(async (environment: NodeJS.ProcessEnv) => ({
      environment,
      stop: stopApp,
    }));
    const fetchApp = vi.fn(async () => {
      const result = readiness.shift();
      if (result instanceof Error) throw result;
      return result ?? new Response(null, { status: 503 });
    });
    const adapters: HarnessAdapters = {
      startStub,
      launchApp,
      fetchApp,
      delay: async () => {},
    };

    return { adapters, startStub, launchApp, fetchApp, stopStub, stopApp };
  }

  it('starts the stub and app with server-side provider URLs, then stops both', async () => {
    const harness = createAdapters();

    const environment = await startTestHarness(
      { appUrl: 'http://127.0.0.1:4321', readinessTimeoutMs: 0 },
      harness.adapters,
    );
    const appEnvironment = harness.launchApp.mock.calls[0]?.[0];

    expect(harness.startStub).toHaveBeenCalledOnce();
    expect(harness.fetchApp).toHaveBeenCalledWith(
      'http://127.0.0.1:4321/api/weather?latitude=invalid&longitude=invalid',
    );
    expect(appEnvironment).toMatchObject({
      NODE_ENV: 'development',
      OPEN_METEO_GEOCODING_BASE_URL: 'http://127.0.0.1:4310/v1/search',
      OPEN_METEO_WEATHER_BASE_URL: 'http://127.0.0.1:4310/v1/forecast',
    });
    expect(appEnvironment).not.toHaveProperty('VITEST');
    expect(environment.appUrl).toBe('http://127.0.0.1:4321');

    await environment.stop();
    await environment.stop();

    expect(harness.stopApp).toHaveBeenCalledOnce();
    expect(harness.stopStub).toHaveBeenCalledOnce();
  });

  it('stops both processes when the app fails to become ready', async () => {
    const harness = createAdapters([
      new Error('not ready'),
    ]);

    await expect(startTestHarness(
      { appUrl: 'http://127.0.0.1:4321', readinessTimeoutMs: 0, pollIntervalMs: 0 },
      harness.adapters,
    )).rejects.toThrow('not ready');

    expect(harness.stopApp).toHaveBeenCalledOnce();
    expect(harness.stopStub).toHaveBeenCalledOnce();
  });

  it('uses the generic readiness error for non-Error failures', async () => {
    const harness = createAdapters();
    harness.fetchApp.mockRejectedValueOnce('offline');

    await expect(startTestHarness(
      { appUrl: 'http://127.0.0.1:4321', readinessTimeoutMs: 0 },
      harness.adapters,
    )).rejects.toThrow('App did not become ready at http://127.0.0.1:4321');
  });

  it('retries readiness after an unexpected HTTP status', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(0);
    const harness = createAdapters([
      new Response(null, { status: 503 }),
      new Response(null, { status: 400 }),
    ]);
    harness.adapters.delay = async (milliseconds) => {
      await vi.advanceTimersByTimeAsync(Math.max(milliseconds, 1));
    };

    await startTestHarness(
      { appUrl: 'http://127.0.0.1:4321', readinessTimeoutMs: 100, pollIntervalMs: 100 },
      harness.adapters,
    );

    expect(harness.fetchApp).toHaveBeenCalledTimes(2);
  });

  it('uses the default bounded delay while retrying until the readiness deadline', async () => {
    let child: ChildProcess;
    child = createChildProcess({
      kill: (signal) => {
        if (signal === 'SIGTERM') queueMicrotask(() => child.emit('exit', 0, null));
        return true;
      },
    });
    const fetchStub = vi.fn(async () => new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', fetchStub);
    const timeout = vi.spyOn(globalThis, 'setTimeout');

    await expect(startTestHarness({
      appUrl: 'http://127.0.0.1:4328',
      readinessTimeoutMs: 1_000,
      pollIntervalMs: 2_000,
    })).rejects.toThrow('App readiness returned HTTP 503');

    const delayValues = timeout.mock.calls
      .map((call) => call[1])
      .filter((milliseconds): milliseconds is number => typeof milliseconds === 'number' && milliseconds < 5_000);
    expect(fetchStub).toHaveBeenCalled();
    expect(delayValues.some((milliseconds) => milliseconds > 0 && milliseconds <= 1_000)).toBe(true);
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
  });

  it('preserves shutdown failures while still stopping the provider stub', async () => {
    const first = createAdapters();
    first.stopApp.mockRejectedValueOnce(new Error('app stop failed'));
    first.stopStub.mockRejectedValueOnce(new Error('stub stop failed'));
    const harness = await startTestHarness(
      { appUrl: 'http://127.0.0.1:4321', readinessTimeoutMs: 0 },
      first.adapters,
    );
    await expect(harness.stop()).rejects.toThrow('app stop failed');
    expect(first.stopStub).toHaveBeenCalledOnce();

    const second = createAdapters();
    second.stopStub.mockRejectedValueOnce(new Error('stub-only failure'));
    const stubFailureHarness = await startTestHarness(
      { appUrl: 'http://127.0.0.1:4321', readinessTimeoutMs: 0 },
      second.adapters,
    );
    await expect(stubFailureHarness.stop()).rejects.toThrow('stub-only failure');
  });

  it('uses the default app port when no port is supplied', async () => {
    createChildProcess();
    const harness = await startDefaultHarness('http://127.0.0.1/');
    expect(vi.mocked(spawn).mock.calls[0]?.[1]).toEqual(expect.arrayContaining([
      '--host',
      '127.0.0.1',
      '--port',
      '4321',
      '--strictPort',
    ]));
    const cwd = vi.mocked(spawn).mock.calls[0]?.[2]?.cwd as URL;
    expect(cwd.pathname).toBe(new URL('../../../../', import.meta.url).pathname);
    const child = vi.mocked(spawn).mock.results[0]?.value as ChildProcess;
    Object.assign(child, { exitCode: 0 });
    await harness.stop();
  });

  it('stops the stub if app startup fails', async () => {
    const harness = createAdapters();
    harness.launchApp.mockRejectedValueOnce(new Error('spawn failed'));

    await expect(startTestHarness(
      { appUrl: 'http://127.0.0.1:4321' },
      harness.adapters,
    )).rejects.toThrow('spawn failed');
    expect(harness.stopStub).toHaveBeenCalledOnce();
  });

  it('starts default adapters and gracefully stops a spawned child process', async () => {
    vi.useFakeTimers();
    const child = createChildProcess({ pid: 43210 });
    const processKill = vi.spyOn(process, 'kill').mockImplementation((_pid, signal) => {
      if (signal === 'SIGTERM') child.emit('exit', 0, null);
      return true;
    });

    const harness = await startDefaultHarness();
    expect(vi.mocked(spawn)).toHaveBeenCalledWith(
      'pnpm',
      expect.arrayContaining(['--filter', '@hyperspec-demo/weather-app', 'dev']),
      expect.objectContaining({ detached: true }),
    );
    expect(vi.mocked(spawn).mock.calls[0]?.[2]).toMatchObject({
      env: expect.objectContaining({
        OPEN_METEO_GEOCODING_BASE_URL: 'http://127.0.0.1:4310/v1/search',
        OPEN_METEO_WEATHER_BASE_URL: 'http://127.0.0.1:4310/v1/forecast',
      }),
    });
    await harness.stop();
    await vi.advanceTimersByTimeAsync(5_000);

    expect(processKill).toHaveBeenCalledWith(-43210, 'SIGTERM');
    expect(processKill).not.toHaveBeenCalledWith(-43210, 'SIGKILL');
    processKill.mockRestore();
  });

  it('uses the child kill fallback and avoids signalling an already stopped process', async () => {
    const child = createChildProcess({
      kill: (signal) => {
        if (signal === 'SIGTERM') queueMicrotask(() => child.emit('exit', 0, null));
        return true;
      },
    });
    const harness = await startDefaultHarness('http://127.0.0.1:4322');
    await harness.stop();
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');

    const exitedChild = createChildProcess({ exitCode: 0 });
    const exitedHarness = await startDefaultHarness('http://127.0.0.1:4323');
    Object.assign(exitedChild, { exitCode: 0 });
    await exitedHarness.stop();
    expect(exitedChild.kill).not.toHaveBeenCalled();

    createChildProcess({ signalCode: 'SIGTERM' });
    const signaledHarness = await startDefaultHarness('http://127.0.0.1:4329');
    const signaledChild = vi.mocked(spawn).mock.results.at(-1)?.value as ChildProcess;
    await signaledHarness.stop();
    expect(signaledChild.kill).not.toHaveBeenCalled();
  });

  it('retries once when the readiness deadline is reached exactly', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(0);
    const harness = createAdapters([
      new Response(null, { status: 503 }),
      new Response(null, { status: 400 }),
    ]);
    harness.adapters.delay = async (milliseconds) => {
      await vi.advanceTimersByTimeAsync(milliseconds);
    };

    const started = await startTestHarness(
      { appUrl: 'http://127.0.0.1:4321', readinessTimeoutMs: 100, pollIntervalMs: 100 },
      harness.adapters,
    );

    expect(harness.fetchApp).toHaveBeenCalledTimes(2);
    await started.stop();
  });

  it('stops retrying after an unsuccessful readiness response at the deadline', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(0);
    const harness = createAdapters([
      new Response(null, { status: 503 }),
      new Response(null, { status: 503 }),
    ]);
    const delays: number[] = [];
    harness.adapters.delay = async (milliseconds) => {
      delays.push(milliseconds);
      await vi.advanceTimersByTimeAsync(Math.max(milliseconds, 1));
    };

    await expect(startTestHarness(
      { appUrl: 'http://127.0.0.1:4321', readinessTimeoutMs: 100, pollIntervalMs: 100 },
      harness.adapters,
    )).rejects.toThrow('App readiness returned HTTP 503');

    expect(harness.fetchApp).toHaveBeenCalledTimes(2);
    expect(delays).toEqual([100]);
  });

  it('escalates termination after the stop timeout', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const child = createChildProcess({ pid: 43211 });
    const processKill = vi.spyOn(process, 'kill').mockReturnValue(true);
    const harness = await startDefaultHarness('http://127.0.0.1:4324');
    const stopping = harness.stop();
    await vi.advanceTimersByTimeAsync(5_000);
    child.emit('exit', null, 'SIGKILL');
    await stopping;

    expect(processKill).toHaveBeenCalledWith(-43211, 'SIGTERM');
    expect(processKill).toHaveBeenCalledWith(-43211, 'SIGKILL');
    processKill.mockRestore();
    vi.useRealTimers();
  });

  it('uses the child signal fallback after the stop timeout', async () => {
    vi.useFakeTimers();
    const child = createChildProcess();
    const harness = await startDefaultHarness('http://127.0.0.1:4326');
    const stopping = harness.stop();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(child.kill).toHaveBeenCalledWith('SIGKILL');
    child.emit('exit', null, 'SIGKILL');
    await stopping;
    vi.useRealTimers();
  });

  it('uses child signals when the host platform is Windows', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const child = createChildProcess({
      pid: 43213,
    });
    const hostProcess = process;
    vi.stubGlobal('process', new Proxy(hostProcess, {
      get(target, property, receiver) {
        if (property === 'platform') return 'win32';
        return Reflect.get(target, property, receiver);
      },
    }));

    const harness = await startDefaultHarness('http://127.0.0.1:4328');
    expect(vi.mocked(spawn).mock.calls[0]?.[2]).toMatchObject({ detached: false });
    const stopping = harness.stop();
    await vi.advanceTimersByTimeAsync(5_000);
    child.emit('exit', null, 'SIGKILL');
    await stopping;

    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    expect(child.kill).toHaveBeenCalledWith('SIGKILL');
  });

  it('resolves process shutdown when signaling the child throws', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const child = createChildProcess({ pid: 43212 });
    const processKill = vi.spyOn(process, 'kill').mockImplementation(() => {
      throw new Error('process already gone');
    });
    const harness = await startDefaultHarness('http://127.0.0.1:4327');

    await expect(harness.stop()).resolves.toBeUndefined();
    expect(processKill).toHaveBeenCalledWith(-43212, 'SIGTERM');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(processKill).toHaveBeenCalledOnce();
    processKill.mockRestore();
    expect(child.kill).not.toHaveBeenCalled();
  });

  it('cleans up the stub when default app spawning fails', async () => {
    createChildProcess({ event: 'error' });

    await expect(startDefaultHarness('http://127.0.0.1:4325')).rejects.toThrow('spawn denied');
  });
});
