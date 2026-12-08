# Workspace rules


All the contents produced by agents MUST aim at converging to a state where all the artifacts are as concise as possible.

This include:

- do not duplicate existing content.
- actively remove identified duplications.
- adopt an imperative, affirmative, straight to the point, tone.
- use negative formulations only when absolutely necessary

This rule is always true, for all kind of artifacts: specs, code, tests,etc.



## Enforce Design Driven Development

All AI sessions MUST use one of the following entrypoint skill:

- intent
- specs
- align
- assess-alignment
- post-mortem
- setup-hyperspec

If this is not the case, ask the user which skill he wants to activate for the session, or fail and stop.



## Enforce Explicit Identifier Naming (No Abbreviation)

Never use abbreviated variable, function parameter, struct field, or constant names anywhere in the codebase. All identifiers MUST be clear, explicit, and self-documenting.

### 1. Mandatory Explicit Names

- Use `tenant_repository` instead of `tenant_repo`
- Use `authenticated_user` instead of `auth_user`
- Use `request` instead of `req`
- Use `response` instead of `res` or `resp`
- Use `error` instead of `err`
- Use `content_type` instead of `ct`
- Use `instant` instead of `inst`
- Use `authorization_url` instead of `auth_url`
- Use `authorization_header` instead of `auth_header`

### 2. Explicit Layer-Suffixed Entity Naming

- Always explicitly name domain entities, DTOs, and data transfer structs suffixed with their layer context and purpose.
- Do NOT use generic abbreviations or generic suffixes like `Dto` (e.g., use `TenantUserRoleApiResponse` or `TenantUserRoleApiRequest` instead of `TenantUserRoleDto`, use `UserCoreEntity` instead of `User`).
- Examples:
  - Use `TenantUserRoleApiEntity` instead of `TenantUserRoleDto`
  - Use `UserCoreEntity` instead of `User` in core context when disambiguating layer scope

### 3. General Requirement

Avoid single-letter variables (e.g. `c`, `e`, `q`, `r`, `t`, `v`, `x`) except in standard mathematical formulas or short iterator closures where context is unambiguous.



## Use Relative Paths for Internal Linking

To ensure repository portability and consistent rendering across different environments (local development, CI/CD, documentation portals), you MUST always use relative paths for internal links.

### 1. Mandatory Relative Paths

- **Never use absolute paths** (e.g., `/home/user/repo/...` or `C:\Users\...`).
- **Avoid root-relative paths** (e.g., `/docs/README.md`) unless the specific environment/framework explicitly requires them and handles them correctly across all platforms. Use directory-relative paths (e.g., `../README.md`) by preference.

### 2. Examples of application

- **Markdown Links:** `[Link Text](./relative/path/to/file.md)`
- **Images & Assets:** `![Alt text](../../assets/image.png)`
- **Mermaid Diagrams:** Use relative URLs in HTML tags for node links: `Node["<a href='./other-doc.md'>Label</a>"]`
- **Code Imports:** Always use relative imports (e.g., `import { foo } from './utils'`) unless using configured path aliases (e.g., `@/components/...`).



## Enforce unique Acceptance Test identifiers

When specifying a new acceptance test, create new acceptance criteria with explicit unique IDs, in the format `aac-[domain/feature]-[index]` (e.g., `aac-domain-ingestion-1` or `aac-tooling-rust-workspace-1`)



## Mermaid Diagrams Standards

When you decide to write or modify Mermaid diagrams anywhere in the workspace, you must adhere to the following standards:

1. **HTML Links:** When adding cross-links inside a mermaid diagram, you MUST use HTML tags (e.g., `Node["<a href='./file.md'>Text</a>"]`) instead of standard markdown links, as standard markdown links break the rendering.
2. **Standard Syntax:** DO NOT use the C4 syntax of mermaid (e.g., `C4Context`, `C4Component`) as it may not be fully supported. Use standard `flowchart`, `graph`, or `classDiagram` instead.
3. **Line Breaks in Labels:** Do NOT use `\n` inside node labels as carriage returns do not render. Use `<br/>` HTML tags instead (e.g., `Node["Line 1<br/>Line 2"]`).
4. **Theme-Aware Styling:** Avoid hardcoding hex colors for `fill` or `stroke` in Mermaid `style` definitions. These break when switching between light and dark themes. Rely on default theme-aware styles or use structural styling (e.g., `stroke-width`, `stroke-dasharray`) without color overrides.



## Specification Navigation

To gain a quick and comprehensive understanding of the repository's specification and its organization, you MUST start by reading the directory map file:

- [directory_map.md](/specs/directory_map.md)

This file provides a tree-view of all available documentation artifacts across functional and technical domains. Use it as your primary entry point for exploring the project's knowledge base.

