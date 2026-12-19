# JFramework Studio

**Understand. Model. Transform. Evolve.**

JFramework Studio is an Angular application for a language-independent, model-driven approach to software development, modernization and complexity management. MVP 01 provides the application shell, the introductory Home page and nine planned feature pages.

## Prerequisites

Use Node.js 24.15 or later in the 24.x line and npm 11. The project was developed with Node.js 24.24.0 and npm 11.21.3. Angular CLI is installed with the project dependencies.

## Install and run

```sh
npm ci
npm start
```

Open [the local app](http://localhost:4200). The development server reloads when application files change.

## Build

```sh
npm run build
```

The production files are written to `dist/jframework-studio/browser/`. Configure a static host to serve `index.html` for client-side routes such as `/model-explorer`.

## Test

```sh
npm test -- --watch=false
```

The Angular test target runs Vitest with jsdom. Omit `-- --watch=false` for watch mode in an interactive terminal.

See [Architecture](ARCHITECTURE.md) for project boundaries and [Implementation report](IMPLEMENTATION_REPORT.md) for verification details.
