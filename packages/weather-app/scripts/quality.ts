import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createQualityReport, type QualityComponentInput } from '../src/application/quality-report.ts';

const scriptPath = fileURLToPath(import.meta.url);
const repositoryRoot = resolve(dirname(scriptPath), '../../..');
const components = [
  { id: 'weather-app', name: 'Weather app' },
  { id: 'end-to-end-tests', name: 'End-to-end tests' },
] as const;
const qualityDirectory = resolve(repositoryRoot, 'reports/quality');
const inputDirectory = resolve(qualityDirectory, 'inputs');
const fingerprintConfigurationFiles = [
  'package.json',
  'pnpm-workspace.yaml',
  'pnpm-lock.yaml',
  'packages/weather-app/package.json',
  'packages/weather-app/tsconfig.json',
  'packages/weather-app/vitest.config.ts',
  'packages/weather-app/stryker.config.mjs',
  'packages/weather-app/astro.config.ts',
  'packages/weather-app/scripts/quality.ts',
  'packages/end-to-end-tests/package.json',
  'packages/end-to-end-tests/tsconfig.json',
  'packages/end-to-end-tests/vitest.config.ts',
  'packages/end-to-end-tests/stryker.vitest.config.ts',
  'packages/end-to-end-tests/stryker.config.mjs',
  'packages/end-to-end-tests/playwright.config.ts',
];

interface MeasurementMetadata {
  component: string;
  fingerprint: string;
  generatedAt: string;
  commandSucceeded: boolean;
  measuredFiles: string[];
  excludedFiles: Array<{ path: string; reason: string }>;
  reportPath: string;
}

async function listFiles(directory: string): Promise<string[]> {
  if (!existsSync(directory)) return [];
  const result: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) result.push(...await listFiles(path));
    else if (entry.isFile()) result.push(path);
  }
  return result;
}

function portable(path: string): string {
  return path.split(sep).join('/');
}

async function calculateFingerprint(): Promise<string> {
  const files = new Set(fingerprintConfigurationFiles.map((path) => resolve(repositoryRoot, path)));
  for (const component of components) {
    const packageRoot = resolve(repositoryRoot, 'packages', component.id);
    for (const directory of ['src', 'tests']) {
      for (const path of await listFiles(resolve(packageRoot, directory))) {
        if (path.endsWith('.ts') && !path.endsWith('.d.ts')) files.add(path);
      }
    }
  }
  const hash = createHash('sha256');
  for (const path of [...files].sort()) {
    if (!existsSync(path)) throw new Error(`Fingerprint input is missing: ${portable(relative(repositoryRoot, path))}`);
    hash.update(portable(relative(repositoryRoot, path)));
    hash.update('\0');
    hash.update(await readFile(path));
    hash.update('\0');
  }
  return hash.digest('hex');
}

async function sourceInventory(componentId: string): Promise<{
  measuredFiles: string[];
  excludedFiles: Array<{ path: string; reason: string }>;
}> {
  const packageRoot = resolve(repositoryRoot, 'packages', componentId);
  const packageFiles = [
    ...await listFiles(resolve(packageRoot, 'src')),
    ...await listFiles(resolve(packageRoot, 'tests')),
    ...[
      'package.json',
      'tsconfig.json',
      'vitest.config.ts',
      'stryker.config.mjs',
      'astro.config.ts',
      'playwright.config.ts',
    ].map((path) => resolve(packageRoot, path)).filter(existsSync),
    ...await listFiles(resolve(packageRoot, '.astro')),
  ];
  const measuredFiles = packageFiles
    .filter((path) => path.startsWith(resolve(packageRoot, 'src') + sep) && path.endsWith('.ts') && !path.endsWith('.d.ts'))
    .map((path) => portable(relative(repositoryRoot, path)))
    .sort();
  const excludedFiles = packageFiles
    .map((path) => portable(relative(repositoryRoot, path)))
    .flatMap((path) => {
      if (path.endsWith('.d.ts')) return [{ path, reason: 'Generated or type-only declaration; it has no executable JavaScript.' }];
      if (path.includes('/tests/')) return [{ path, reason: 'Test code drives measurements and is not first-party application source.' }];
      if (path.endsWith('.config.ts') || path.endsWith('.config.mjs') || path.endsWith('/tsconfig.json')) {
        return [{ path, reason: 'Tool or test configuration is not measured executable source.' }];
      }
      if (path.endsWith('/src/pages/index.astro')) {
        return [{ path, reason: 'Astro markup template; executable client logic is measured from its imported TypeScript module.' }];
      }
      return [];
    });
  if (measuredFiles.length === 0) throw new Error(`No executable TypeScript source found in ${componentId}`);
  return { measuredFiles, excludedFiles };
}

async function writeMetadata(path: string, metadata: MeasurementMetadata): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(metadata)}\n`);
}

function execute(componentId: string, args: string[]): boolean {
  const packageRoot = resolve(repositoryRoot, 'packages', componentId);
  const result = spawnSync('pnpm', args, { cwd: packageRoot, stdio: 'inherit' });
  return result.status === 0;
}

function executeMutation(componentId: string): boolean {
  const result = spawnSync(
    'pnpm',
    ['exec', 'stryker', 'run', `packages/${componentId}/stryker.config.mjs`],
    { cwd: repositoryRoot, stdio: 'inherit' },
  );
  return result.status === 0;
}

async function runMeasurements(kind: 'coverage' | 'mutation'): Promise<boolean> {
  await mkdir(inputDirectory, { recursive: true });
  let success = true;
  const fingerprintBefore = await calculateFingerprint();

  for (const component of components) {
    const inventory = await sourceInventory(component.id);
    const commandSucceeded = kind === 'coverage'
      ? execute(component.id, ['exec', 'vitest', 'run', '--coverage'])
      : executeMutation(component.id);
    const fingerprintAfter = await calculateFingerprint();
    if (fingerprintAfter !== fingerprintBefore) {
      success = false;
      console.error(`Source or configuration changed while ${kind} was running; ${component.id} results are not recorded.`);
      continue;
    }
    const reportPath = kind === 'coverage'
      ? `packages/${component.id}/coverage/coverage-final.json`
      : `packages/${component.id}/reports/mutation/mutation.json`;
    const absoluteReportPath = resolve(repositoryRoot, reportPath);
    if (!existsSync(absoluteReportPath)) {
      success = false;
      console.error(`${kind} did not produce the expected input: ${reportPath}`);
      continue;
    }
    await writeMetadata(resolve(inputDirectory, `${component.id}-${kind}.json`), {
      component: component.id,
      fingerprint: fingerprintAfter,
      generatedAt: new Date().toISOString(),
      commandSucceeded,
      measuredFiles: inventory.measuredFiles,
      excludedFiles: inventory.excludedFiles,
      reportPath,
    });
    if (!commandSucceeded) success = false;
  }

  if (await calculateFingerprint() !== fingerprintBefore) {
    console.error('Source or configuration changed during measurement; rerun both measurement targets.');
    success = false;
  }
  if (kind === 'coverage') {
    const coveragePassed = await checkCoverageTargets(fingerprintBefore);
    success = success && coveragePassed;
  }
  return success;
}

function countCovered(counts: number[]): { covered: number; total: number } {
  return { covered: counts.filter((count) => count > 0).length, total: counts.length };
}

function lineCounters(file: {
  s?: Record<string, number>;
  statementMap?: Record<string, { start: { line: number } }>;
}): number[] {
  if (!file.statementMap) return Object.values(file.s ?? {});
  const lines = new Map<number, boolean>();
  for (const [id, location] of Object.entries(file.statementMap)) {
    lines.set(location.start.line, (lines.get(location.start.line) ?? false) || (file.s?.[id] ?? 0) > 0);
  }
  return [...lines.values()].map((covered) => Number(covered));
}

async function checkCoverageTargets(fingerprint: string): Promise<boolean> {
  let passed = true;
  for (const component of components) {
    const metadataPath = resolve(inputDirectory, `${component.id}-coverage.json`);
    const coveragePath = resolve(repositoryRoot, `packages/${component.id}/coverage/coverage-final.json`);
    if (!existsSync(metadataPath) || !existsSync(coveragePath)) {
      passed = false;
      continue;
    }
    const metadata = JSON.parse(await readFile(metadataPath, 'utf8')) as MeasurementMetadata;
    const coverage = JSON.parse(await readFile(coveragePath, 'utf8')) as Record<string, {
      s?: Record<string, number>;
      f?: Record<string, number>;
      b?: Record<string, number[]>;
      statementMap?: Record<string, { start: { line: number } }>;
    }>;
    if (metadata.fingerprint !== fingerprint) {
      console.error(`Coverage inputs are stale for ${component.id}.`);
      passed = false;
      continue;
    }
    for (const [name, values] of Object.entries({
      statements: Object.values(coverage).flatMap((file) => Object.values(file.s ?? {})),
      branches: Object.values(coverage).flatMap((file) => Object.values(file.b ?? {}).flat()),
      functions: Object.values(coverage).flatMap((file) => Object.values(file.f ?? {})),
      lines: Object.values(coverage).flatMap(lineCounters),
    })) {
      const { covered, total } = countCovered(values);
      if (covered !== total) {
        console.error(`${component.id} ${name} coverage: ${covered}/${total} (${total === 0 ? 100 : Math.round((covered / total) * 10000) / 100}%), target 100%.`);
        passed = false;
      }
    }
  }
  return passed;
}

async function readMetadata(path: string): Promise<MeasurementMetadata> {
  if (!existsSync(path)) throw new Error(`Missing measurement metadata: ${portable(relative(repositoryRoot, path))}`);
  return JSON.parse(await readFile(path, 'utf8')) as MeasurementMetadata;
}

async function buildReport(): Promise<boolean> {
  const expectedFingerprint = await calculateFingerprint();
  const inputs: QualityComponentInput[] = [];
  for (const component of components) {
    const coverageMetadata = await readMetadata(resolve(inputDirectory, `${component.id}-coverage.json`));
    const mutationMetadata = await readMetadata(resolve(inputDirectory, `${component.id}-mutation.json`));
    const coveragePath = resolve(repositoryRoot, coverageMetadata.reportPath);
    const mutationPath = resolve(repositoryRoot, mutationMetadata.reportPath);
    if (coverageMetadata.component !== component.id || mutationMetadata.component !== component.id) {
      throw new Error(`Measurement metadata component mismatch for ${component.id}`);
    }
    if (!existsSync(coveragePath)) throw new Error(`Missing Vitest coverage JSON: ${portable(relative(repositoryRoot, coveragePath))}`);
    if (!existsSync(mutationPath)) throw new Error(`Missing Stryker JSON: ${portable(relative(repositoryRoot, mutationPath))}`);
    if (coverageMetadata.reportPath !== `packages/${component.id}/coverage/coverage-final.json`) {
      throw new Error(`Incompatible coverage report path for ${component.id}`);
    }
    if (mutationMetadata.reportPath !== `packages/${component.id}/reports/mutation/mutation.json`) {
      throw new Error(`Incompatible mutation report path for ${component.id}`);
    }
    const inventory = await sourceInventory(component.id);
    if (JSON.stringify(coverageMetadata.measuredFiles) !== JSON.stringify(inventory.measuredFiles)
      || JSON.stringify(mutationMetadata.measuredFiles) !== JSON.stringify(inventory.measuredFiles)) {
      throw new Error(`Measured-source inventory changed for ${component.id}; rerun coverage and mutation.`);
    }
    inputs.push({
      id: component.id,
      name: component.name,
      packagePath: `packages/${component.id}`,
      fingerprint: coverageMetadata.fingerprint,
      coverageFingerprint: coverageMetadata.fingerprint,
      mutationFingerprint: mutationMetadata.fingerprint,
      expectedFingerprint,
      coverage: JSON.parse(await readFile(coveragePath, 'utf8')) as QualityComponentInput['coverage'],
      stryker: JSON.parse(await readFile(mutationPath, 'utf8')) as unknown,
      measuredFiles: inventory.measuredFiles,
      excludedFiles: inventory.excludedFiles,
      coverageRunSucceeded: coverageMetadata.commandSucceeded,
      mutationRunSucceeded: mutationMetadata.commandSucceeded,
      coverageLink: `../../packages/${component.id}/coverage/index.html`,
      mutationLink: `../../packages/${component.id}/reports/mutation/index.html`,
    });
  }
  const report = createQualityReport({
    version: '1',
    timestamp: new Date().toISOString(),
    components: inputs,
  });
  await mkdir(qualityDirectory, { recursive: true });
  await writeFile(resolve(qualityDirectory, 'summary.json'), `${JSON.stringify(report.summary)}\n`);
  await writeFile(resolve(qualityDirectory, 'index.html'), report.html);

  let passed = true;
  for (const component of report.summary.components) {
    if (!component.runsSucceeded.coverage) {
      console.error(`${component.id} coverage tests failed.`);
      passed = false;
    }
    if (!component.runsSucceeded.mutation) {
      console.error(`${component.id} Stryker run failed (including its configured threshold).`);
      passed = false;
    }
    for (const [metric, values] of Object.entries(component.coverage)) {
      if (values.percent < 100) {
        console.error(`${component.id} ${metric} coverage is ${values.covered}/${values.total} (${values.percent}%), target 100%.`);
        passed = false;
      }
    }
    if (component.mutation.score < 100) {
      console.error(`${component.id} mutation score is ${component.mutation.killed}/${component.mutation.valid} (${component.mutation.score}%), target 100%.`);
      passed = false;
    }
  }
  if (report.summary.overall.mutation.score < 100) passed = false;
  console.log(`Quality reports written to ${portable(relative(repositoryRoot, qualityDirectory))}.`);
  return passed;
}

async function main(): Promise<void> {
  const target = process.argv[2];
  if (target === 'coverage' || target === 'mutation') {
    if (!await runMeasurements(target)) process.exitCode = 1;
    return;
  }
  if (target === 'report') {
    if (!await buildReport()) process.exitCode = 1;
    return;
  }
  throw new Error('Usage: quality.ts <coverage|mutation|report>');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
