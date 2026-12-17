# MelkFlow — Stage 1 Repository Audit

Date: 2026-12-14  
Workspace: `melkflow` (local workspace root)

## 1. Executive summary

The workspace is completely empty. There is no existing application, Git repository, package manifest, source code, database schema, or design system to preserve or migrate. MelkFlow therefore starts from a clean slate.

## 2. Evidence

| Check | Result |
| --- | --- |
| Files and folders at root (including hidden) | 0 |
| Files below root | None |
| Git repository | Not initialized |
| `package.json` / lockfile | Absent |
| Existing Next.js / React app | Absent |
| Existing UI components or styles | Absent |
| Prisma schema or migrations | Absent |
| Environment files / secrets | None found |
| Local Node.js | v24.21.0 |
| Local npm | 11.19.0 |
| Python (bundled tooling runtime) | Present |

No files were overwritten or removed during this audit.

## 3. Stack decision

The requested preferred stack fits a clean initialization:

- **Next.js 16.5 App Router** with the default Server Components model.
- **React 19** with **JavaScript / JSX only**; no TypeScript files or configuration.
- **Tailwind CSS 4** through `@tailwindcss/postcss`, with semantic CSS custom properties.
- **Vazirmatn** as a local variable font for Persian typography.
- **lucide-react** for a single, consistent vector icon family.
- **No database work**: PostgreSQL and Prisma are intentionally not initialized and no schema is created or modified in this UI phase.

Additional dependencies were deliberately avoided: no component kit, state library, chart library, form library, animation library, or icon set beyond Lucide.

## 4. Environment notes

- The machine's global npm cache was not writable from the workspace sandbox. Dependency installation uses a workspace-local npm cache (ignored by Git) so no machine-level configuration is changed.
- npm's PowerShell shim is blocked by the local execution policy; `npm.cmd` works and is used for command execution.
- The production UI will use local font and image assets so it does not depend on third-party CDNs at runtime.

## 5. Proposed project structure

```text
melkflow/
├─ docs/                        # Audit, UX architecture, design system, QA notes
├─ public/
│  └─ images/                   # Local property imagery / brand assets
├─ src/
│  ├─ app/
│  │  ├─ (auth)/                # Login and forgot-password routes
│  │  ├─ (app)/                 # Authenticated workspace shell + pages
│  │  ├─ p/[id]/                # Public property presentation page
│  │  ├─ globals.css            # Design tokens + base styles
│  │  ├─ layout.js              # RTL, metadata, providers
│  │  └─ page.js                # Root redirect
│  ├─ components/
│  │  ├─ ui/                    # Buttons, inputs, cards, badges, modal, dropdown
│  │  ├─ layout/                # Sidebar, header, app shell, page headers
│  │  ├─ properties/            # Property cards, filters, wizard sections
│  │  ├─ customers/             # Customer cards, requirement blocks
│  │  ├─ followups/             # Follow-up lists and forms
│  │  └─ dashboard/             # Dashboard widgets
│  ├─ data/                     # Realistic Persian mock data
│  ├─ lib/                      # Formatting, matching, helpers
│  └─ providers/                # Client-side demo state + toast context
└─ qa-artifacts/                # Local visual/QA evidence (ignored by Git)
```

## 6. Constraints applied to later stages

1. All application data is mock data held in a client provider; optional browser persistence is a demo convenience, not a backend.
2. No authentication backend, file upload, email, WhatsApp, payment, or database operation is implied by the interface.
3. Public presentation links use local mock IDs; they are not publicly resolvable outside the running app.
4. No database schema will be introduced until the backend phase is explicitly approved.
5. UI decisions preserve the required visual language: navy `#14213D`, ivory `#F1ECE3`, amber `#FFB020`, white surfaces, Vazirmatn, and full RTL.

## 7. Assumptions

- The product is a private agent workspace, not a public listing marketplace.
- The demo opens directly into the authenticated workspace; login is a functional UI prototype and does not create a real session.
- Persian (Jalali) dates are displayed with `Intl.DateTimeFormat('fa-IR-u-ca-persian')`; date inputs use the browser's native date control. No Jalali date-picker dependency is added in the UI phase.
- Sample agents, customers, and properties are fictional.

## 8. Gate

The repository is safe to initialize. Implementation proceeds on the clean structure above with no destructive changes.
