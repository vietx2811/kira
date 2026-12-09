# Changelog

All notable changes to KIRA are documented here.

## [1.2.0] - 2026-12-10

### Added

- Node details open in a side-peek on the right: select one node to edit its title, body, tags, palette, source, and history without covering the canvas.
- Explore for image nodes: find similar images on Pinterest, then review the images you save from the browser in a tray and keep or discard each one. Kept images land on the canvas linked to the original.
- Connections in Settings: the browser extension reports whether you are signed in to Pinterest, and Find Similar opens the sign-in page first when you are not. KIRA never sees your password, cookies, or account details.
- Canvas Info moves to the sidebar rail, next to the Library.
- Pick a model instead of a provider. Claude Code, Codex, OpenAI, Anthropic, Gemini, OpenRouter, Ollama, LM Studio, and Apple Foundation Models share one app-wide AI connection.
- One Kira entry point: an orb in the canvas corner opens a right panel with Chat and a review queue for AI suggestions, with undo for batch-created nodes.
- Kira reads your persona from `~/.creative-os/user.json` and adds it to text prompts. Edit it in Settings, General.
- Six relation kinds with icons, editable link labels, and Mindmap auto-organize at real card sizes.
- Open Mermaid files or paste a diagram to draw it on the canvas.
- A new node editor with a title field, properties row, bubble menu, and slash menu.
- KIRA asks before closing a window with unsaved tabs.
- A double-click installer, `Install KIRA.command`, installs KIRA into `/Applications` and signs the app, its native helpers, and the Safari extension.

### Changed

- Settings, Library, the Kira panel, and workspace controls are rebuilt on Untitled UI React for consistent controls, focus, and keyboard behavior.
- Panning and zooming large boards stays smooth: about 57 fps with 200 nodes, up from 17.
- Captured images are downloaded and analyzed for real instead of trusting the page URL.
- An opaque window shell replaces the translucent material for steadier contrast in light and dark mode.
- Interface text across the canvas, Settings, side-peek, Explore, and Library is translated to Vietnamese. AI status messages are translated when shown.

### Fixed

- Project data is no longer lost on branch switch, open, or delete, and older project packages open instead of failing silently.
- PowerPoint export works and the Outline scrolls.
- AI text and vision calls reach the model in the macOS app, and invalid OpenRouter keys are reported plainly.
- Buttons that submit a form, Escape, and the first click after typing with Vietnamese Telex input work in the macOS app.
- Focus stays inside dialogs and returns to the node card when node details close.
- The capture server reads request bodies correctly, answers with real error codes, and only accepts the KIRA extension.
- Capture downloads no longer hang, and new nodes avoid overlapping existing ones.
- Dependency security updates, including DOMPurify, Tiptap, Vite, Mermaid, and markdown-it.

## [1.1.0] - 2026-08-17

### Added

- Kira Dock with contextual AI assistance, file attachments, and provider routing.
- Vision-assisted reference tagging for OpenAI-compatible, Anthropic, Gemini, and Ollama providers, with local fallback behavior.
- Direct node editing, richer details overlays, frames, stickers, and improved node-link workflows.
- Responsive tag overflow and filtering for dense reference libraries.

### Changed

- Reworked the Library into a compact, image-forward browser with clearer tag controls.
- Improved node interactions, selection behavior, morphing, link paths, and canvas navigation.
- Unified the macOS shell, capture surfaces, drawers, and chrome around the current translucent material system.

### Fixed

- Improved save reliability, capture delivery, drag and drop, and Pinterest image handling.
- Fixed several canvas hit-testing, link affordance, panel overlap, and responsive layout issues.
- Refined Safari and Chrome extension packaging and inactive-app states.

## [1.0.1] - 2026-07-27

- macOS chrome, canvas geometry, save reliability, temporary tab names, resizing, and Safari extension fixes.

## [1.0.0] - 2026-07-27

- First public Apple Silicon release from VX Studio.

[1.2.0]: https://github.com/vietx2811/kira/releases/tag/v1.2.0
[1.1.0]: https://github.com/vietx2811/kira/releases/tag/v1.1.0
[1.0.1]: https://github.com/vietx2811/kira/releases/tag/v1.0.1
[1.0.0]: https://github.com/vietx2811/kira/releases/tag/v1.0.0
