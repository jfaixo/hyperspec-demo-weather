import { spawn, type ChildProcess } from 'node:child_process';
import { createOpenMeteoStub } from './open-meteo-stub';

export interface ManagedAppProcess {
  stop(): Promise<void>;
}

export interface RunningOpenMeteoStub {
  geocodingUrl: string;
  weatherUrl: string;
  stop(): Promise<void>;
}

export interface HarnessAdapters {
  startStub(): Promise<RunningOpenMeteoStub>;
  launchApp(environment: NodeJS.ProcessEnv): Promise<ManagedAppProcess>;
  fetchApp(url: string): Promise<Response>;
  delay(milliseconds: number): Promise<void>;
}

export interface TestHarnessOptions {
  appUrl: string;
  readinessTimeoutMs?: number;
  pollIntervalMs?: number;
  environment?: NodeJS.ProcessEnv;
}

export interface TestHarness {
  readonly appUrl: string;
  stop(): Promise<void>;
}

function readinessUrl(appUrl: string): string {
  const url = new URL('/api/weather', appUrl);
  url.search = new URLSearchParams({ latitude: 'invalid', longitude: 'invalid' }).toString();
  return url.toString();
}

function stopChildProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      try {
        if (child.pid && process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch {
        // The child may have exited between the timeout and signal.
      }
    }, 5_000);
    child.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });

    try {
      if (child.pid && process.platform !== 'win32') process.kill(-child.pid, 'SIGTERM');
      else child.kill('SIGTERM');
    } catch {
      clearTimeout(timeout);
      resolve();
    }
  });
}

function createDefaultAdapters(options: TestHarnessOptions): HarnessAdapters {
  const stubPort = Number(new URL(options.appUrl).port) === 4321 ? 4310 : 0;
  const appHost = new URL(options.appUrl).hostname;
  return {
    async startStub() {
      const stub = createOpenMeteoStub({ host: appHost, port: stubPort });
      const urls = await stub.start();
      return { ...urls, stop: () => stub.stop() };
    },
    async launchApp(environment) {
      const app = new URL(options.appUrl);
      const child = spawn(
        'pnpm',
        [
          '--filter',
          '@hyperspec-demo/weather-app',
          'dev',
          '--host',
          app.hostname,
          '--port',
          app.port || '4321',
          '--strictPort',
        ],
        {
          cwd: new URL('../../../', import.meta.url),
          env: environment,
          detached: process.platform !== 'win32',
          stdio: 'inherit',
        },
      );
      await new Promise<void>((resolve, reject) => {
        child.once('spawn', resolve);
        child.once('error', reject);
      });
      return { stop: () => stopChildProcess(child) };
    },
    fetchApp: (url) => fetch(url),
    delay: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  };
}

export async function startTestHarness(
  options: TestHarnessOptions,
  adapters: HarnessAdapters = createDefaultAdapters(options),
): Promise<TestHarness> {
  const readinessTimeoutMs = options.readinessTimeoutMs ?? 30_000;
  const pollIntervalMs = options.pollIntervalMs ?? 200;
  const stub = await adapters.startStub();
  let app: ManagedAppProcess | undefined;
  let stopped = false;

  const stop = async (): Promise<void> => {
    if (stopped) return;
    stopped = true;
    let stopError: unknown;
    try {
      await app?.stop();
    } catch (error) {
      stopError = error;
    }
    try {
      await stub.stop();
    } catch (error) {
      stopError ??= error;
    }
    if (stopError) throw stopError;
  };

  try {
    const appEnvironment: NodeJS.ProcessEnv = {
      ...process.env,
      ...options.environment,
      NODE_ENV: 'development',
      OPEN_METEO_GEOCODING_BASE_URL: stub.geocodingUrl,
      OPEN_METEO_WEATHER_BASE_URL: stub.weatherUrl,
    };
    delete appEnvironment.VITEST;
    delete appEnvironment.VITEST_WORKER_ID;
    app = await adapters.launchApp(appEnvironment);

    const deadline = Date.now() + readinessTimeoutMs;
    let lastError: unknown;
    do {
      try {
        const response = await adapters.fetchApp(readinessUrl(options.appUrl));
        if (response.status === 400) return { appUrl: options.appUrl, stop };
        lastError = new Error(`App readiness returned HTTP ${response.status}`);
      } catch (error) {
        lastError = error;
      }
      if (Date.now() >= deadline) break;
      const remainingMs = deadline - Date.now();
      await adapters.delay(Math.min(pollIntervalMs, remainingMs));
    } while (Date.now() <= deadline);

    throw lastError instanceof Error
      ? lastError
      : new Error(`App did not become ready at ${options.appUrl}`);
  } catch (error) {
    try {
      await stop();
    } catch {
      // Preserve the startup or readiness error; teardown was still attempted.
    }
    throw error;
  }
}
