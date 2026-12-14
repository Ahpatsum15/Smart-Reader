# Repository Guidelines

## Project Structure & Module Organization

The desktop app combines a React/Vite renderer with Electron and Python helpers. UI entry points and components live in `src/`; shared UI helpers are in `src/utils/`, and styles are in `src/styles.css`. Electron's main, preload, and feature bridges are in `electron/`. PDF processing, retrieval, and scientific analysis helpers are in `python/`. Shared explanation-mode data is in `shared/`. Tests are under `tests/`, with JavaScript tests in `.cjs` files and Python tests in `test_*.py` files.

## Build, Test, and Development Commands

- `npm install` installs JavaScript dependencies.
- `npm run dev` starts Vite and Electron together for local development.
- `npm run build` creates the production renderer bundle in `dist/`.
- `npm start` builds the renderer and launches the desktop app.
- `npm test` runs the Node test files and Python unittest suite.
- `python3 -m unittest discover -s tests -v` runs only the Python tests.

Python features may need Python 3 packages such as `pypdf`, `sympy`, and `pillow`; PDF utilities such as `pdftotext`/`pdftoppm` are supplied by `poppler-utils`.

## Coding Style & Naming Conventions

Follow the surrounding code: React components use `.jsx` and PascalCase filenames, utility modules use descriptive camelCase filenames, and Electron modules use `.cjs`. Python modules use lowercase snake_case. Keep UI components focused, use the existing bridge boundary for renderer-to-Electron operations, and avoid placing secrets in source or committed configuration. No formatter or linter is configured in `package.json`; keep formatting consistent with nearby files.

## Testing Guidelines

Add regression tests alongside the feature they cover in `tests/`. Name Python test modules `test_<area>.py`; use Node's built-in test runner for `.cjs` tests. Run `npm test` for changes that affect application behavior, and `npm run build` for renderer changes.

## Commit & Pull Request Guidelines

The available history contains only the initial commit, so no established commit-message convention can be inferred. Use a short imperative subject that names the change (for example, `Add paper memory controls`). Pull requests should summarize behavior changes, list validation commands and outcomes, link related issues when available, and include screenshots or short recordings for visible UI changes.

## Security & Configuration

Keep API keys in the app's settings or environment variables; never commit credentials, private PDFs, generated bundles, or local user data. Document any new system or Python dependency and handle file paths and external-process failures explicitly.
