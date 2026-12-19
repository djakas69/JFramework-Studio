# JFramework Studio architecture

## Frontend structure

The application uses Angular 22, TypeScript 6, standalone components, Angular Router and SCSS. TypeScript strict mode and Angular strict template checking apply throughout the application.

| Location | Responsibility |
| --- | --- |
| `src/app/core/` | Navigation sequence and shared route labels |
| `src/app/layout/` | Header, collapsible sidebar and footer |
| `src/app/features/home/` | Introduction page, static content and responsive HTML and CSS diagrams |
| `src/app/features/<feature>/` | Path, title and navigation metadata for each planned feature |
| `src/app/shared/` | Route-title-driven placeholder shared by the planned features |

The root component owns shell layout and navigation visibility. The sidebar starts open above 760 px and collapsed at narrower widths, with independent toggle state for each layout. A successful navigation on a narrow screen closes the sidebar and moves focus to the main content. Angular Router marks the current link and lazy-loads the Home and placeholder components. Unknown paths return to Home.

## Model and system boundaries

The JFramework JSON Model is the Primary Source of Information for modeled applications. Angular is the planned interface for understanding, editing, visualizing and validating the model. The Home page's copy and illustrations describe JFramework itself. Application-specific facts, interpretation and developer intent belong in the model workflow.

Analysis algorithms are planned for the server side. Source integration components send inputs to the planned JFramework API through an independent integration boundary. The presentation layer has no runtime dependency on a source language, repository provider or AI agent. The MVP documents integrations and model workflows as static content.

## Verification

The Angular CLI test target uses Vitest with jsdom. Tests exercise the actual router and rendered shell, including the default route, current-page state, navigation collapse behavior and every planned feature path. They also verify the rendered principles and migration proof-of-concept information.
