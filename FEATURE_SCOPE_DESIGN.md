# Feature scope design

The Feature Evidence Package opens with an empty developer-owned scope. An Analysis report or a JFramework Model can be opened later. The session-local scope has an identifier, name, description, objective, source technology and target technology. It also has ordered lists for included, excluded and mocked functionality, known limitations, open questions and developer notes. The identifier, name and objective are required for export. Developers can add, edit and remove list entries and revise the scalar fields.

If a model is open, Studio previews supported defaults and offers an explicit action to fill empty fields. It recognizes the feature name and description in metadata, source and target technology, and the `included`, `excluded` and `mock` lists in `featureScope`. It copies a structured target-technology declaration as its original JSON text. The action keeps existing draft values and does not infer a feature ID, an objective, open questions or developer notes. No scope values or selections write back to the model.

The scope records the developer's proposed boundary. Evidence selections identify source facts. The package preserves both for a later iteration, including questions about omissions and notes about missing information. It contains no generated interpretation.
