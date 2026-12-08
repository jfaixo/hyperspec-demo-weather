import { startTestHarness } from '../src/test-harness';

export default async function globalSetup(): Promise<() => Promise<void>> {
  const harness = await startTestHarness({ appUrl: 'http://127.0.0.1:4321' });
  return () => harness.stop();
}
