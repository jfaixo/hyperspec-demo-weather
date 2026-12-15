export type CoverageMetricName = 'statements' | 'branches' | 'functions' | 'lines';
export type MutantStatus = 'Killed' | 'Survived' | 'Timeout' | 'NoCoverage' | 'RuntimeError' | 'CompileError';

export interface CoverageFile {
  s?: Record<string, number>;
  f?: Record<string, number>;
  b?: Record<string, number[]>;
  statementMap?: Record<string, { start: { line: number } }>;
}

export interface QualityComponentInput {
  id: string;
  name: string;
  packagePath: string;
  fingerprint: string;
  coverageFingerprint: string;
  mutationFingerprint: string;
  expectedFingerprint: string;
  coverage: Record<string, CoverageFile>;
  stryker: unknown;
  measuredFiles: string[];
  excludedFiles: Array<{ path: string; reason: string }>;
  coverageRunSucceeded: boolean;
  mutationRunSucceeded: boolean;
  equivalentMutants?: Record<string, string>;
  coverageLink: string;
  mutationLink: string;
}

export interface QualityReportInput {
  version: string;
  timestamp: string;
  components: QualityComponentInput[];
}

interface RawMetric {
  covered: number;
  total: number;
  percent: number;
}

interface FileCoverage {
  path: string;
  metrics: Record<CoverageMetricName, RawMetric>;
}

interface MutantOutcome {
  id: string;
  file: string;
  status: MutantStatus;
  mutator: string;
  description: string;
  reason: string;
  equivalentJustification?: string;
}

interface ComponentSummary {
  id: string;
  name: string;
  fingerprint: string;
  coverage: Record<CoverageMetricName, RawMetric>;
  files: FileCoverage[];
  mutation: {
    killed: number;
    valid: number;
    score: number;
    outcomes: Record<MutantStatus, number>;
    mutants: MutantOutcome[];
  };
  exclusions: Array<{ path: string; reason: string }>;
  links: { coverage: string; mutation: string };
  runsSucceeded: { coverage: boolean; mutation: boolean };
}

export interface QualityReportSummary {
  version: string;
  timestamp: string;
  fingerprint: string;
  overall: {
    coverage: Record<CoverageMetricName, RawMetric>;
    mutation: {
      killed: number;
      valid: number;
      score: number;
      outcomes: Record<MutantStatus, number>;
    };
  };
  components: ComponentSummary[];
  exclusions: Array<{ component: string; path: string; reason: string }>;
}

export interface QualityReport {
  summary: QualityReportSummary;
  html: string;
}

const metricNames: CoverageMetricName[] = ['statements', 'branches', 'functions', 'lines'];
const mutantStatuses: MutantStatus[] = ['Killed', 'Survived', 'Timeout', 'NoCoverage', 'RuntimeError', 'CompileError'];
const acceptedComponents = ['weather-app', 'end-to-end-tests'];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function percent(covered: number, total: number): number {
  return total === 0 ? 100 : Number(((covered / total) * 100).toFixed(2));
}

function emptyMetric(): RawMetric {
  return { covered: 0, total: 0, percent: 100 };
}

function emptyMetrics(): Record<CoverageMetricName, RawMetric> {
  return {
    statements: emptyMetric(),
    branches: emptyMetric(),
    functions: emptyMetric(),
    lines: emptyMetric(),
  };
}

function countMetric(
  metrics: Record<CoverageMetricName, RawMetric>,
  metric: CoverageMetricName,
  counts: number[],
): void {
  metrics[metric].total += counts.length;
  metrics[metric].covered += counts.filter((count) => count > 0).length;
  metrics[metric].percent = percent(metrics[metric].covered, metrics[metric].total);
}

function mapFilePath(filePath: string, packagePath: string): string {
  const normalPath = filePath.replaceAll('\\', '/');
  const marker = `/${packagePath}/`;
  const markerIndex = normalPath.lastIndexOf(marker);
  if (markerIndex >= 0) return `${packagePath}/${normalPath.slice(markerIndex + marker.length)}`;
  if (normalPath.startsWith('src/')) return `${packagePath}/${normalPath}`;
  return filePath;
}

function lineHits(coverage: CoverageFile): number[] {
  const statements = coverage.s ?? {};
  if (!coverage.statementMap) return Object.values(statements);
  const lines = new Map<number, boolean>();
  for (const [id, location] of Object.entries(coverage.statementMap)) {
    const line = location.start.line;
    lines.set(line, (lines.get(line) ?? false) || (statements[id] ?? 0) > 0);
  }
  return [...lines.values()].map((covered) => Number(covered));
}

function toCoverageFiles(input: QualityComponentInput): FileCoverage[] {
  const fileEntries = Object.entries(input.coverage);
  const files = fileEntries.map(([filePath, coverage]) => {
    const metrics = emptyMetrics();
    countMetric(metrics, 'statements', Object.values(coverage.s ?? {}));
    countMetric(metrics, 'functions', Object.values(coverage.f ?? {}));
    countMetric(metrics, 'branches', Object.values(coverage.b ?? {}).flat());
    countMetric(metrics, 'lines', lineHits(coverage));
    return { path: mapFilePath(filePath, input.packagePath), metrics };
  }).sort((left, right) => left.path.localeCompare(right.path));

  const actual = new Set(files.map((file) => file.path));
  const missingFiles = input.measuredFiles.filter((file) => !actual.has(file));
  assert(missingFiles.length === 0, `Coverage is missing measured files: ${missingFiles.join(', ')}`);
  const unexpectedFiles = files.filter((file) => !input.measuredFiles.includes(file.path));
  assert(unexpectedFiles.length === 0, `Coverage contains unmeasured files: ${unexpectedFiles.map((file) => file.path).join(', ')}`);
  return files;
}

function sumFileCoverage(files: FileCoverage[]): Record<CoverageMetricName, RawMetric> {
  const metrics = emptyMetrics();
  for (const file of files) {
    for (const metric of metricNames) {
      metrics[metric].covered += file.metrics[metric].covered;
      metrics[metric].total += file.metrics[metric].total;
      metrics[metric].percent = percent(metrics[metric].covered, metrics[metric].total);
    }
  }
  return metrics;
}

function getStatus(value: unknown): MutantStatus {
  assert(typeof value === 'string', 'Stryker mutant is missing a status');
  const status = mutantStatuses.find((candidate) => candidate.toLowerCase() === value.toLowerCase());
  assert(status, `Unsupported Stryker mutant status: ${value}`);
  return status;
}

function readMutants(stryker: unknown): Array<{ file: string; mutant: Record<string, unknown> }> {
  assert(typeof stryker === 'object' && stryker !== null && 'files' in stryker, 'Stryker JSON must contain a files object');
  const files = (stryker as { files: unknown }).files;
  assert(typeof files === 'object' && files !== null && !Array.isArray(files), 'Stryker JSON files must be an object');
  const mutants: Array<{ file: string; mutant: Record<string, unknown> }> = [];
  for (const [file, value] of Object.entries(files)) {
    assert(typeof value === 'object' && value !== null && 'mutants' in value, `Stryker JSON has an incompatible file entry: ${file}`);
    const fileMutants = (value as { mutants: unknown }).mutants;
    assert(Array.isArray(fileMutants), `Stryker JSON mutants must be an array: ${file}`);
    for (const mutant of fileMutants) {
      assert(typeof mutant === 'object' && mutant !== null, `Stryker JSON has an invalid mutant in ${file}`);
      mutants.push({ file: file.replaceAll('\\', '/'), mutant: mutant as Record<string, unknown> });
    }
  }
  return mutants;
}

function toMutantOutcomes(input: QualityComponentInput): {
  outcomes: Record<MutantStatus, number>;
  mutants: MutantOutcome[];
  killed: number;
  valid: number;
} {
  const outcomes: Record<MutantStatus, number> = {
    Killed: 0,
    Survived: 0,
    Timeout: 0,
    NoCoverage: 0,
    RuntimeError: 0,
    CompileError: 0,
  };
  const mutants = readMutants(input.stryker).map(({ file, mutant }) => {
    const status = getStatus(mutant.status);
    outcomes[status] += 1;
    const id = String(mutant.id ?? '');
    assert(id.length > 0, `Stryker mutant in ${file} is missing an id`);
    const location = mutant.location as { start?: { line?: number } } | undefined;
    const line = location?.start?.line;
    const displayFile = `${mapFilePath(file, input.packagePath)}${typeof line === 'number' ? `:${line}` : ''}`;
    const justification = input.equivalentMutants?.[id];
    return {
      id,
      file: displayFile,
      status,
      mutator: typeof mutant.mutatorName === 'string' ? mutant.mutatorName : 'Unknown',
      description: typeof mutant.description === 'string' ? mutant.description : '',
      reason: typeof mutant.statusReason === 'string' ? mutant.statusReason : '',
      ...(justification ? { equivalentJustification: justification } : {}),
    };
  }).sort((left, right) => left.file.localeCompare(right.file) || left.id.localeCompare(right.id));

  const valid = outcomes.Killed + outcomes.Survived + outcomes.Timeout + outcomes.NoCoverage + outcomes.RuntimeError;
  return { outcomes, mutants, killed: outcomes.Killed, valid };
}

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\'', '&#39;');
}

function metricRows(metrics: Record<CoverageMetricName, RawMetric>): string {
  return metricNames.map((metric) => `<tr><th>${metric}</th><td>${metrics[metric].covered}/${metrics[metric].total}</td><td>${metrics[metric].percent}%</td></tr>`).join('');
}

function renderHtml(summary: QualityReportSummary): string {
  const componentSections = summary.components.map((component) => {
    const files = component.files.map((file) => `<tr><td>${escapeHtml(file.path)}</td>${metricNames.map((metric) => `<td>${file.metrics[metric].covered}/${file.metrics[metric].total} (${file.metrics[metric].percent}%)</td>`).join('')}</tr>`).join('');
    const mutants = component.mutation.mutants.map((mutant) => {
      const rationale = mutant.equivalentJustification
        ? `<br><strong>Equivalent review:</strong> ${escapeHtml(mutant.equivalentJustification)}`
        : '';
      return `<tr class="status-${mutant.status.toLowerCase()}"><td>${escapeHtml(mutant.status)}</td><td>${escapeHtml(mutant.id)}</td><td>${escapeHtml(mutant.file)}</td><td>${escapeHtml(mutant.mutator)}</td><td>${escapeHtml(mutant.reason || mutant.description)}${rationale}</td></tr>`;
    }).join('');
    return `<section><h2>${escapeHtml(component.name)}</h2>
      <p>Mutation score: ${component.mutation.killed}/${component.mutation.valid} (${component.mutation.score}%). Outcomes: ${mutantStatuses.map((status) => `${status} ${component.mutation.outcomes[status]}`).join(', ')}.</p>
      <nav><a href="${escapeHtml(component.links.coverage)}">Coverage details</a> · <a href="${escapeHtml(component.links.mutation)}">Stryker report</a></nav>
      <h3>Coverage totals</h3><table><thead><tr><th>Metric</th><th>Covered / total</th><th>Percent</th></tr></thead><tbody>${metricRows(component.coverage)}</tbody></table>
      <h3>Per-file coverage</h3><table><thead><tr><th>File</th>${metricNames.map((metric) => `<th>${metric}</th>`).join('')}</tr></thead><tbody>${files}</tbody></table>
      <h3>Mutant outcomes</h3><table><thead><tr><th>Status</th><th>ID</th><th>File</th><th>Mutator</th><th>Details</th></tr></thead><tbody>${mutants}</tbody></table>
      <h3>Excluded files</h3><ul>${component.exclusions.map((item) => `<li>${escapeHtml(item.path)} — ${escapeHtml(item.reason)}</li>`).join('')}</ul>
    </section>`;
  }).join('');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Quality report</title>
<style>
body{font:15px/1.5 system-ui,sans-serif;margin:0 auto;padding:2rem;max-width:90rem;color:#172554;background:#f8fafc}
h1,h2{color:#1e3a8a}section{margin:2rem 0;padding:1.5rem;background:white;border:1px solid #cbd5e1;border-radius:12px;overflow-x:auto}
table{width:100%;border-collapse:collapse;margin:1rem 0}th,td{text-align:left;padding:.55rem;border-bottom:1px solid #e2e8f0;vertical-align:top}
th{background:#eff6ff}.status-survived,.status-timeout,.status-nocoverage,.status-runtimeerror,.status-compileerror{background:#fff1f2}.status-killed{background:#f0fdf4}
a{color:#1d4ed8}.muted{color:#475569}
</style></head><body><h1>Quality report</h1>
<p>Generated ${escapeHtml(summary.timestamp)} · fingerprint <code>${escapeHtml(summary.fingerprint)}</code></p>
<section><h2>Overall</h2><p>Mutation score: ${summary.overall.mutation.killed}/${summary.overall.mutation.valid} (${summary.overall.mutation.score}%). Outcomes: ${mutantStatuses.map((status) => `${status} ${summary.overall.mutation.outcomes[status]}`).join(', ')}.</p>
<table><thead><tr><th>Metric</th><th>Covered / total</th><th>Percent</th></tr></thead><tbody>${metricRows(summary.overall.coverage)}</tbody></table></section>
${componentSections}
<footer class="muted">Summary data: <a href="./summary.json">summary.json</a></footer></body></html>`;
}

export function createQualityReport(input: QualityReportInput): QualityReport {
  assert(input.version.length > 0, 'Report version is required');
  assert(!Number.isNaN(Date.parse(input.timestamp)), 'Report timestamp is invalid');
  assert(input.components.length === acceptedComponents.length, 'Both workspace components must be reported');
  assert(new Set(input.components.map((component) => component.id)).size === input.components.length, 'Component ids must be unique');

  const fingerprints = new Set<string>();
  const components = input.components.map((component): ComponentSummary => {
    assert(acceptedComponents.includes(component.id), `Unsupported component: ${component.id}`);
    assert(component.fingerprint === component.expectedFingerprint, `Stale ${component.id} inputs: source/config fingerprint changed`);
    assert(component.coverageFingerprint === component.fingerprint, `Coverage fingerprint mismatch for ${component.id}`);
    assert(component.mutationFingerprint === component.fingerprint, `Mutation fingerprint mismatch for ${component.id}`);
    assert(component.measuredFiles.length > 0, `No measured source files for ${component.id}`);
    assert(component.measuredFiles.every((file) => file.startsWith(`${component.packagePath}/src/`)), `Invalid measured source inventory for ${component.id}`);
    assert(component.excludedFiles.every((file) => file.path.length > 0 && file.reason.length > 0), `Exclusions require paths and reasons for ${component.id}`);
    fingerprints.add(component.fingerprint);
    const files = toCoverageFiles(component);
    const mutation = toMutantOutcomes(component);
    return {
      id: component.id,
      name: component.name,
      fingerprint: component.fingerprint,
      coverage: sumFileCoverage(files),
      files,
      mutation: {
        killed: mutation.killed,
        valid: mutation.valid,
        score: percent(mutation.killed, mutation.valid),
        outcomes: mutation.outcomes,
        mutants: mutation.mutants,
      },
      exclusions: component.excludedFiles,
      links: { coverage: component.coverageLink, mutation: component.mutationLink },
      runsSucceeded: { coverage: component.coverageRunSucceeded, mutation: component.mutationRunSucceeded },
    };
  });
  assert(fingerprints.size === 1, 'Coverage and mutation inputs do not share the same source/config fingerprint');

  const overallCoverage = emptyMetrics();
  const overallOutcomes: Record<MutantStatus, number> = {
    Killed: 0,
    Survived: 0,
    Timeout: 0,
    NoCoverage: 0,
    RuntimeError: 0,
    CompileError: 0,
  };
  for (const component of components) {
    for (const metric of metricNames) {
      overallCoverage[metric].covered += component.coverage[metric].covered;
      overallCoverage[metric].total += component.coverage[metric].total;
      overallCoverage[metric].percent = percent(overallCoverage[metric].covered, overallCoverage[metric].total);
    }
    for (const status of mutantStatuses) {
      overallOutcomes[status] += component.mutation.outcomes[status];
    }
  }
  const overallValid = overallOutcomes.Killed + overallOutcomes.Survived + overallOutcomes.Timeout + overallOutcomes.NoCoverage + overallOutcomes.RuntimeError;
  const fingerprint = [...fingerprints][0]!;
  const summary: QualityReportSummary = {
    version: input.version,
    timestamp: input.timestamp,
    fingerprint,
    overall: {
      coverage: overallCoverage,
      mutation: {
        killed: overallOutcomes.Killed,
        valid: overallValid,
        score: percent(overallOutcomes.Killed, overallValid),
        outcomes: overallOutcomes,
      },
    },
    components,
    exclusions: components.flatMap((component) => component.exclusions.map((item) => ({
      component: component.id,
      ...item,
    }))),
  };
  return { summary, html: renderHtml(summary) };
}
