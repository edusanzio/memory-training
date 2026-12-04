# Repository Guidelines

## Project Structure & Module Organization

This is a client-side React 19 application for PAO/Dominic digit-memory training, built with Vite and Tailwind CSS.

- `src/main.jsx` mounts the application in React Strict Mode.
- `src/App.jsx` contains the training interface, sequence generation, answer validation, speech synthesis, timers, and settings persistence.
- `src/index.css` imports Tailwind and defines root sizing. `src/App.css` defines the training interface's palette, shared controls, and responsive styles.
- `src/assets/` holds bundled assets; `public/` holds files served directly.
- `vite.config.js` configures React and Tailwind plugins; `eslint.config.js` defines lint rules. Production output goes to `dist/`.

## Build, Test, and Development Commands

- `npm ci`: install dependencies using the committed `package-lock.json`.
- `npm run dev`: start the Vite development server with hot reload.
- `npm run build`: generate the production bundle in `dist/`.
- `npm run preview`: serve the production bundle locally after building.
- `npm run lint`: check JavaScript and JSX with ESLint, including React Hooks and Fast Refresh rules.

## Coding Style & Naming Conventions

Use JavaScript ES modules and functional React components with hooks. Indent with two spaces. Follow the surrounding file's punctuation: `App.jsx` uses double quotes and semicolons, while configuration files use single quotes without semicolons. No formatter is configured.

Use PascalCase for components, camelCase for functions and state, and uppercase snake case for constants such as `DOMINIC_TAIL`. Keep user-facing copy in Portuguese and preserve UTF-8 accents. Use Tailwind utilities for interface styling. Clean up intervals, speech handlers, and keyboard listeners in effects.

## Testing Guidelines

There is no automated test framework, test script, or coverage threshold configured. Run lint and build checks, and report any existing failures separately from new regressions. Manually verify sequence generation, ordinary and Dominic validation, 30/50-digit settings, practice mode, speech controls, timer behavior, and settings after reload when relevant to a change. Display and speech use the original digit order; Dominic validation transforms that order.

## Commit & Pull Request Guidelines

History mixes short Portuguese descriptions with `feat:` and `chore:` prefixes. Prefer concise, imperative messages with a suitable prefix, such as `fix: corrigir validação Dominic`.

Keep pull requests focused. Describe the behavior change, link relevant issues, list verification performed, and include screenshots for visible interface changes. Mention changes to `memorizador-*` localStorage keys or saved-setting behavior. Commit lockfile updates with dependency changes; exclude `node_modules/` and `dist/`.
