# Tempvs UI design

Use the [Library proposal workspace](src/library/pages/LibraryProposalWorkspace.tsx) as the reference for review, setup, and other guided workflows. Reuse the [shared workspace styles](src/component/workspace.css) and [guide workspace](src/onboarding/GuideWorkspace.tsx) where their structure fits.

- Use warm paper surfaces, sand-colored toolbars, and thin dividers. Use the sage selected state and a labeled status pill for meaningful states. Keep the forest-green primary action in the detail pane’s action area.
- Use a compact list and a wider detail pane for tasks with several selectable steps or records. At widths below 992 px, show one pane at a time. Keep a visible Back control in the detail pane, focus the pane on row activation, and restore focus to the selected row on return.
- Keep one clear primary action per visible pane. Use outlined secondary controls, short task-oriented copy, and 44 px mobile row targets. Preserve useful actions and established permissions when changing a layout.
- Keep optional guidance compact near the main task. In the Library, the catalogue leads, progress appears while topics remain, and the header links to the dedicated guide for learning and reference. Home opens on the Wall, whose header shows progress while setup steps remain and links to the dedicated profile setup guide.
- Lead public detail pages with the facts visitors need and the action they are most likely to take. Use the split layout for browsing collections, previewing sources, and reviewing requests. Restore filters, focus, and scroll when returning to a list.
- Verify keyboard activation and focus, mobile and desktop layouts, loading and empty states, and the workflow’s normal entry points. Use the existing Playwright and unit suites for the affected flows.
