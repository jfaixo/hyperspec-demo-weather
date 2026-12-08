import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const repositoryRoot = resolve(fileURLToPath(new URL('../../../..', import.meta.url)));

describe('pnpm workspace public API', () => {
  // Specification: specs/01-cross-cutting/technical/repository-housekeeping.md, aac-workspace-1.
  it('aac_workspace_1_exposes_both_typescript_components_and_root_commands', async function aac_workspace_1_exposes_both_typescript_components_and_root_commands() {
    const rootManifest = JSON.parse(
      await readFile(resolve(repositoryRoot, 'package.json'), 'utf8'),
    ) as {
      packageManager: string;
      private: boolean;
      scripts: Record<string, string>;
    };
    const workspaceConfiguration = await readFile(
      resolve(repositoryRoot, 'pnpm-workspace.yaml'),
      'utf8',
    );
    const weatherAppManifest = JSON.parse(
      await readFile(resolve(repositoryRoot, 'packages/weather-app/package.json'), 'utf8'),
    ) as {
      name: string;
      type: string;
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    const endToEndTestsManifest = JSON.parse(
      await readFile(resolve(repositoryRoot, 'packages/end-to-end-tests/package.json'), 'utf8'),
    ) as {
      name: string;
      type: string;
      devDependencies: Record<string, string>;
    };
    const requiredRootCommands = [
      'dev',
      'build',
      'test:unit',
      'test:e2e',
      'test:coverage',
      'test:mutation',
      'test:report',
    ];

    expect(workspaceConfiguration).toContain('- packages/*');
    expect(rootManifest).toMatchObject({
      packageManager: 'pnpm@12.23.0',
      private: true,
    });
    expect(weatherAppManifest).toMatchObject({
      name: '@hyperspec-demo/weather-app',
      type: 'module',
    });
    expect(weatherAppManifest.dependencies).toHaveProperty('astro');
    expect(weatherAppManifest.devDependencies).toHaveProperty('typescript');
    expect(endToEndTestsManifest).toMatchObject({
      name: '@hyperspec-demo/end-to-end-tests',
      type: 'module',
    });
    expect(endToEndTestsManifest.devDependencies).toHaveProperty('@playwright/test');
    expect(endToEndTestsManifest.devDependencies).toHaveProperty('typescript');
    await expect(
      readFile(resolve(repositoryRoot, 'packages/weather-app/tsconfig.json'), 'utf8'),
    ).resolves.toBeTruthy();
    await expect(
      readFile(resolve(repositoryRoot, 'packages/end-to-end-tests/tsconfig.json'), 'utf8'),
    ).resolves.toBeTruthy();
    expect(Object.keys(rootManifest.scripts)).toEqual(
      expect.arrayContaining(requiredRootCommands),
    );
  });
});
