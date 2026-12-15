import { describe, expect, it } from 'vitest';
import { createQualityReport, type QualityComponentInput, type QualityReportInput } from '../../src/application/quality-report';

const timestamp = '2026-12-08T10:00:00.000Z';
const fingerprint = 'a'.repeat(64);

function createComponent(id: 'weather-app' | 'end-to-end-tests'): QualityComponentInput {
  const packagePath = `packages/${id}`;
  const sourcePath = `${packagePath}/src/example.ts`;
  return {
    id,
    name: id === 'weather-app' ? 'Weather app' : 'End-to-end tests',
    packagePath,
    fingerprint,
    coverageFingerprint: fingerprint,
    mutationFingerprint: fingerprint,
    expectedFingerprint: fingerprint,
    coverage: {
      [`/workspace/${sourcePath}`]: {
        s: { '0': 1, '1': 0 },
        f: { '0': 1 },
        b: { '0': [1, 0] },
        statementMap: {
          '0': { start: { line: 1 } },
          '1': { start: { line: 1 } },
          '2': { start: { line: 2 } },
        },
      },
      [`/workspace/${packagePath}/src/empty.ts`]: {},
      ...(id === 'weather-app'
        ? {
            'C:\\workspace\\packages\\weather-app\\src\\windows.ts': {
              s: { '0': 1 },
              f: { '0': 1 },
              b: { '0': [1] },
              statementMap: { '0': { start: { line: 1 } } },
            },
            '/packages/weather-app/src/root.ts': {
              s: { '0': 1 },
              f: { '0': 1 },
              b: { '0': [1] },
              statementMap: { '0': { start: { line: 1 } } },
            },
            'src/local.ts': { s: { '0': 0, '1': 1 }, f: { '0': 1 } },
          }
        : {}),
    },
    stryker: {
      schemaVersion: '1',
      files: {
        'src/example.ts': {
          mutants: [
            { id: `${id}-survived`, status: 'Survived', mutatorName: 'EqualityOperator', statusReason: 'No test assertion', location: { start: { line: 1 } } },
          ],
        },
        'src\\example.ts': {
          mutants: [
            { id: `${id}-killed`, status: 'Killed', mutatorName: 'BooleanLiteral', description: 'Replaced a boolean', location: { start: { line: 1 } } },
          ],
        },
      },
    },
    measuredFiles: [
      sourcePath,
      `${packagePath}/src/empty.ts`,
      ...(id === 'weather-app'
        ? [
            `${packagePath}/src/windows.ts`,
            `${packagePath}/src/root.ts`,
            `${packagePath}/src/local.ts`,
          ]
        : []),
    ],
    excludedFiles: [
      { path: `${packagePath}/vitest.config.ts`, reason: 'Test configuration <not measured> & excluded from source coverage' },
      { path: `${packagePath}/tsconfig.json`, reason: 'Type-only configuration is not executable' },
    ],
    coverageRunSucceeded: true,
    mutationRunSucceeded: true,
    coverageLink: `../../${packagePath}/coverage/index.html`,
    mutationLink: `../../${packagePath}/reports/mutation/index.html`,
  };
}

function createInput(): QualityReportInput {
  return {
    version: '1',
    timestamp,
    components: [createComponent('weather-app'), createComponent('end-to-end-tests')],
  };
}

describe('quality report public API', () => {
  // Specification: specs/01-cross-cutting/technical/testing-and-feedback-loop.md, aac-quality-report-1.
  it('aac_quality_report_1_aggregates_matching_coverage_and_stryker_json_into_html_and_summary', function aac_quality_report_1_aggregates_matching_coverage_and_stryker_json_into_html_and_summary() {
    const report = createQualityReport(createInput());

    expect(report.summary).toMatchObject({
      version: '1',
      timestamp,
      fingerprint,
      overall: {
        coverage: {
          statements: { covered: 5, total: 8, percent: 62.5 },
          branches: { covered: 4, total: 6, percent: 66.67 },
          functions: { covered: 5, total: 5, percent: 100 },
          lines: { covered: 5, total: 8, percent: 62.5 },
        },
        mutation: {
          killed: 2,
          valid: 4,
          score: 50,
          outcomes: { Killed: 2, Survived: 2, Timeout: 0, NoCoverage: 0, RuntimeError: 0, CompileError: 0 },
        },
      },
    });
    expect(report.summary.components.map((component) => component.id)).toEqual([
      'weather-app',
      'end-to-end-tests',
    ]);
    expect(report.summary.components[0]?.files.map((file) => file.path)).toContain('packages/weather-app/src/example.ts');
    expect(report.summary.components[0]?.coverage).toMatchObject({
      statements: { covered: 4, total: 6, percent: 66.67 },
      branches: { covered: 3, total: 4, percent: 75 },
      functions: { covered: 4, total: 4, percent: 100 },
      lines: { covered: 4, total: 6, percent: 66.67 },
    });
    expect(report.summary.components[0]?.files.map((file) => file.path)).toEqual([
      'packages/weather-app/src/empty.ts',
      'packages/weather-app/src/example.ts',
      'packages/weather-app/src/local.ts',
      'packages/weather-app/src/root.ts',
      'packages/weather-app/src/windows.ts',
    ]);
    expect(report.summary.components[0]?.files[0]?.metrics).toMatchObject({
      statements: { covered: 0, total: 0, percent: 100 },
      branches: { covered: 0, total: 0, percent: 100 },
      functions: { covered: 0, total: 0, percent: 100 },
      lines: { covered: 0, total: 0, percent: 100 },
    });
    expect(report.summary.exclusions).toContainEqual({
      component: 'weather-app',
      path: 'packages/weather-app/vitest.config.ts',
      reason: 'Test configuration <not measured> & excluded from source coverage',
    });
    expect(report.summary.components[0]?.mutation.mutants).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'weather-app-killed', status: 'Killed', mutator: 'BooleanLiteral' }),
      expect.objectContaining({ id: 'weather-app-survived', status: 'Survived', reason: 'No test assertion' }),
    ]));
    expect(report.html).toContain('<title>Quality report</title>');
    expect(report.html).toContain('<h2>Overall</h2>');
    expect(report.html).toContain('<h3>Coverage totals</h3>');
    expect(report.html).toContain('<h3>Per-file coverage</h3>');
    expect(report.html).toContain('<h3>Mutant outcomes</h3>');
    expect(report.html).toContain('<h3>Excluded files</h3>');
    expect(report.html).toContain('href="../../packages/weather-app/coverage/index.html"');
    expect(report.html).toContain('href="../../packages/weather-app/reports/mutation/index.html"');
    expect(report.html).toContain('No test assertion');
    expect(report.html).toContain('BooleanLiteral');
    expect(report.html).toContain('Test configuration &lt;not measured&gt; &amp; excluded from source coverage');
    expect(report.html).toContain('Coverage details');
    expect(report.html).toContain('Stryker report');
    expect(report.html).toContain('packages/end-to-end-tests/src/example.ts');
    expect(report.html).toContain(
      '<li>packages/weather-app/vitest.config.ts — Test configuration &lt;not measured&gt; &amp; excluded from source coverage</li><li>packages/weather-app/tsconfig.json — Type-only configuration is not executable</li>',
    );
    expect(report.html).toContain(
      '<tr class="status-killed"><td>Killed</td><td>weather-app-killed</td><td>packages/weather-app/src/example.ts:1</td><td>BooleanLiteral</td><td>Replaced a boolean</td></tr>',
    );
    expect(report.html).toMatch(
      /<tr class="status-killed">.*<\/tr><tr class="status-survived">/,
    );
    expect(report.html).toContain('<tr><th>statements</th><td>4/6</td><td>66.67%</td></tr>');
    expect(report.html).toContain(
      '<tr><th>statements</th><td>5/8</td><td>62.5%</td></tr><tr><th>branches</th><td>4/6</td><td>66.67%</td></tr>',
    );
    expect(report.html).toContain(
      '<tr><th>File</th><th>statements</th><th>branches</th><th>functions</th><th>lines</th></tr>',
    );
    expect(report.html).toContain(
      '<tr><td>packages/weather-app/src/example.ts</td><td>1/2 (50%)</td><td>1/2 (50%)</td><td>1/1 (100%)</td><td>1/2 (50%)</td></tr>',
    );
    expect(report.html).toMatch(
      /<tr><td>packages\/weather-app\/src\/empty\.ts<\/td>.*?<\/tr><tr><td>packages\/weather-app\/src\/example\.ts<\/td>/,
    );
    expect(report.html).toContain('<h2>Overall</h2>');
    expect(report.html).toContain('<tr class="status-killed">');
    expect(report.html).toContain('Mutation score: 2/4 (50%). Outcomes: Killed 2, Survived 2, Timeout 0, NoCoverage 0, RuntimeError 0, CompileError 0.');
    expect(report.html).toMatch(/<\/section><section><h2>End-to-end tests<\/h2>/);
    expect(report.summary.components[0]?.mutation.mutants.map((mutant) => mutant.id)).toEqual([
      'weather-app-killed',
      'weather-app-survived',
    ]);
    expect(report.summary.components[0]?.mutation.mutants[0]?.file)
      .toBe('packages/weather-app/src/example.ts:1');
    expect(report.summary.components[0]?.mutation.mutants[1]?.file)
      .toBe('packages/weather-app/src/example.ts:1');
  });

  // Specification: specs/01-cross-cutting/technical/testing-and-feedback-loop.md, aac-quality-report-2.
  it('aac_quality_report_2_rejects_missing_stale_and_incompatible_measurement_inputs', function aac_quality_report_2_rejects_missing_stale_and_incompatible_measurement_inputs() {
    const missing = createInput();
    missing.components.pop();
    expect(() => createQualityReport(missing)).toThrow('Both workspace components must be reported');

    const stale = createInput();
    stale.components[0]!.expectedFingerprint = 'b'.repeat(64);
    expect(() => createQualityReport(stale)).toThrow('Stale weather-app inputs');

    const incompatible = createInput();
    incompatible.components[0]!.coverageFingerprint = 'c'.repeat(64);
    expect(() => createQualityReport(incompatible)).toThrow('Coverage fingerprint mismatch');

    const invalidMutant = createInput();
    const mutantFile = (invalidMutant.components[0]!.stryker as { files: Record<string, { mutants: Array<Record<string, unknown>> }> }).files['src/example.ts']!;
    mutantFile.mutants[0]!.status = 'not-a-stryker-status';
    expect(() => createQualityReport(invalidMutant)).toThrow('Unsupported Stryker mutant status');

    const unexpectedCoverage = createInput();
    unexpectedCoverage.components[0]!.coverage['/workspace/unmeasured.ts'] = {};
    expect(() => createQualityReport(unexpectedCoverage))
      .toThrowError(/Coverage contains unmeasured files: \/workspace\/unmeasured\.ts$/);
    unexpectedCoverage.components[0]!.coverage['/workspace/also-unmeasured.ts'] = {};
    expect(() => createQualityReport(unexpectedCoverage))
      .toThrowError(/Coverage contains unmeasured files: \/workspace\/also-unmeasured\.ts, \/workspace\/unmeasured\.ts$/);

    const missingStatus = createInput();
    const missingStatusFile = (missingStatus.components[0]!.stryker as { files: Record<string, { mutants: Array<Record<string, unknown>> }> }).files['src/example.ts']!;
    missingStatusFile.mutants[0]!.status = undefined;
    expect(() => createQualityReport(missingStatus)).toThrow('Stryker mutant is missing a status');

    const missingId = createInput();
    const missingIdFile = (missingId.components[0]!.stryker as { files: Record<string, { mutants: Array<Record<string, unknown>> }> }).files['src/example.ts']!;
    missingIdFile.mutants[0]!.id = undefined;
    expect(() => createQualityReport(missingId)).toThrow('missing an id');

    const invalidVersion = createInput();
    invalidVersion.version = '';
    expect(() => createQualityReport(invalidVersion)).toThrow('Report version is required');

    const invalidTimestamp = createInput();
    invalidTimestamp.timestamp = 'not-a-date';
    expect(() => createQualityReport(invalidTimestamp)).toThrow('Report timestamp is invalid');

    const duplicateComponent = createInput();
    duplicateComponent.components[1]!.id = 'weather-app';
    expect(() => createQualityReport(duplicateComponent)).toThrow('Component ids must be unique');

    const incompatibleComponent = createInput();
    incompatibleComponent.components[0]!.id = 'unknown-component';
    expect(() => createQualityReport(incompatibleComponent)).toThrow('Unsupported component');

    const noMeasuredFiles = createInput();
    noMeasuredFiles.components[0]!.measuredFiles = [];
    expect(() => createQualityReport(noMeasuredFiles)).toThrow('No measured source files');

    const invalidMeasuredPath = createInput();
    invalidMeasuredPath.components[0]!.measuredFiles[0] = 'packages/weather-app/tests/test.ts';
    expect(() => createQualityReport(invalidMeasuredPath)).toThrow('Invalid measured source inventory');

    const invalidExclusion = createInput();
    invalidExclusion.components[0]!.excludedFiles.push({
      path: '',
      reason: 'Missing path',
    });
    expect(() => createQualityReport(invalidExclusion)).toThrow('Exclusions require paths and reasons');
    invalidExclusion.components[0]!.excludedFiles.push({
      path: 'packages/weather-app/valid.ts',
      reason: 'Valid exclusion',
    });
    expect(() => createQualityReport(invalidExclusion)).toThrow('Exclusions require paths and reasons');
    const invalidExclusionReason = createInput();
    invalidExclusionReason.components[0]!.excludedFiles = [{
      path: 'packages/weather-app/unexplained.ts',
      reason: '',
    }];
    expect(() => createQualityReport(invalidExclusionReason)).toThrow('Exclusions require paths and reasons');

    const invalidMutantStructure = createInput();
    invalidMutantStructure.components[0]!.stryker = {
      files: { 'src/example.ts': { mutants: [null] } },
    };
    expect(() => createQualityReport(invalidMutantStructure)).toThrow('invalid mutant');
    invalidMutantStructure.components[0]!.stryker = {
      files: { 'src/example.ts': { mutants: ['invalid'] } },
    };
    expect(() => createQualityReport(invalidMutantStructure)).toThrow('invalid mutant');

    const invalidStrykerFiles = createInput();
    invalidStrykerFiles.components[0]!.stryker = { files: [] };
    expect(() => createQualityReport(invalidStrykerFiles)).toThrow('files must be an object');

    const missingStrykerFiles = createInput();
    missingStrykerFiles.components[0]!.stryker = null;
    expect(() => createQualityReport(missingStrykerFiles)).toThrow('must contain a files object');

    const invalidStrykerEntry = createInput();
    invalidStrykerEntry.components[0]!.stryker = { files: { 'src/example.ts': null } };
    expect(() => createQualityReport(invalidStrykerEntry)).toThrow('incompatible file entry');
    invalidStrykerEntry.components[0]!.stryker = { files: { 'src/example.ts': 'invalid' } };
    expect(() => createQualityReport(invalidStrykerEntry)).toThrow('incompatible file entry');

    const invalidStrykerMutantList = createInput();
    invalidStrykerMutantList.components[0]!.stryker = {
      files: { 'src/example.ts': { mutants: {} } },
    };
    expect(() => createQualityReport(invalidStrykerMutantList)).toThrow('mutants must be an array');

    const missingCoverage = createInput();
    delete missingCoverage.components[0]!.coverage['/workspace/packages/weather-app/src/example.ts'];
    expect(() => createQualityReport(missingCoverage))
      .toThrowError(/Coverage is missing measured files: packages\/weather-app\/src\/example\.ts$/);
    delete missingCoverage.components[0]!.coverage['C:\\workspace\\packages\\weather-app\\src\\windows.ts'];
    expect(() => createQualityReport(missingCoverage))
      .toThrowError(/Coverage is missing measured files: packages\/weather-app\/src\/example\.ts, packages\/weather-app\/src\/windows\.ts$/);

    const mismatchedMutation = createInput();
    mismatchedMutation.components[0]!.mutationFingerprint = 'd'.repeat(64);
    expect(() => createQualityReport(mismatchedMutation)).toThrow('Mutation fingerprint mismatch');

    const mismatchedComponentFingerprints = createInput();
    mismatchedComponentFingerprints.components[1]!.fingerprint = 'e'.repeat(64);
    mismatchedComponentFingerprints.components[1]!.coverageFingerprint = 'e'.repeat(64);
    mismatchedComponentFingerprints.components[1]!.mutationFingerprint = 'e'.repeat(64);
    mismatchedComponentFingerprints.components[1]!.expectedFingerprint = 'e'.repeat(64);
    expect(() => createQualityReport(mismatchedComponentFingerprints))
      .toThrow('do not share the same source/config fingerprint');
  });

  // Specification: specs/01-cross-cutting/technical/testing-and-feedback-loop.md, aac-quality-report-3.
  it('aac_quality_report_3_counts_timeouts_and_no_coverage_and_shows_equivalent_survivors_and_compile_errors', function aac_quality_report_3_counts_timeouts_and_no_coverage_and_shows_equivalent_survivors_and_compile_errors() {
    const input = createInput();
    const component = input.components[0]!;
    const file = (component.stryker as { files: Record<string, { mutants: Array<Record<string, unknown>> }> }).files['src/example.ts']!;
    file.mutants.push(
      { id: 'timeout', status: 'Timeout', mutatorName: 'ArithmeticOperator' },
      { id: 'no-coverage', status: 'NoCoverage', statusReason: 17 },
      { id: 'runtime-error', status: 'RuntimeError', mutatorName: 'UnaryOperator' },
      { id: 'compile-error', status: 'CompileError', mutatorName: 'EqualityOperator' },
    );
    component.equivalentMutants = { [`${component.id}-survived`]: 'The changed comparison preserves all supported input behavior.' };
    file.mutants[0]!.mutatorName = undefined;
    file.mutants[0]!.description = `Diff with <tag>, apostrophe ' and "quote" & ampersand`;
    file.mutants[0]!.statusReason = 17;
    delete file.mutants[0]!.location;

    const report = createQualityReport(input);
    const weather = report.summary.components[0]!;

    expect(weather.mutation).toMatchObject({
      killed: 1,
      valid: 5,
      score: 20,
      outcomes: { Killed: 1, Survived: 1, Timeout: 1, NoCoverage: 1, RuntimeError: 1, CompileError: 1 },
    });
    expect(weather.mutation.mutants.find((mutant) => mutant.id === `${component.id}-survived`))
      .toMatchObject({ status: 'Survived', equivalentJustification: 'The changed comparison preserves all supported input behavior.' });
    expect(weather.mutation.mutants.find((mutant) => mutant.id === 'no-coverage')?.reason).toBe('');
    expect(weather.mutation.mutants.find((mutant) => mutant.id === 'no-coverage')?.mutator).toBe('Unknown');
    expect(weather.mutation.mutants.find((mutant) => mutant.id === 'no-coverage')?.description).toBe('');
    expect(weather.mutation.mutants.find((mutant) => mutant.id === 'no-coverage')?.file)
      .toBe('packages/weather-app/src/example.ts');
    expect(weather.mutation.mutants.find((mutant) => mutant.id === 'timeout')?.file)
      .toBe('packages/weather-app/src/example.ts');
    expect(report.html).toContain('The changed comparison preserves all supported input behavior.');
    expect(report.html).toContain('CompileError');
    expect(report.html).toContain('NoCoverage');
    expect(report.html).toContain('RuntimeError');
    expect(report.html).toContain('Timeout');
    expect(report.html).toContain('Mutation score: 1/5 (20%). Outcomes: Killed 1, Survived 1, Timeout 1, NoCoverage 1, RuntimeError 1, CompileError 1.');
    expect(report.html).toContain('packages/weather-app/src/example.ts</td><td>Unknown</td>');
    expect(report.html).toContain('status-compileerror');
    expect(report.summary.overall.mutation).toMatchObject({
      killed: 2,
      valid: 7,
      score: 28.57,
      outcomes: { Killed: 2, Survived: 2, Timeout: 1, NoCoverage: 1, RuntimeError: 1, CompileError: 1 },
    });
    expect(report.html).toContain('status-killed');
    expect(report.html).toContain('Diff with &lt;tag&gt;, apostrophe &#39; and &quot;quote&quot; &amp; ampersand');
  });
});
