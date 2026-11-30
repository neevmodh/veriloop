# Jaimin’s workspace redesign handoff

Neev, start review on Overview, then try the counter preset on Audit and Generate at a phone width. This branch implements the Round 2 UI polish described in [the team briefing](jaimin.md) and adds a scroll-driven chip exhibit to the existing React application.

## What shipped

| Area | What to inspect |
| --- | --- |
| Workspace | The top navigation, environment panel, skip link, light palette, editor labels, chart colors and responsive grid span the verification workflow. Start in `frontend/src/components/Layout.tsx` and `frontend/src/styles.css`. |
| Overview | Audit and Generate lead directly into the existing workflows. Recent runs and the benchmark snapshot use the existing API. See `frontend/src/pages/Dashboard.tsx`. |
| Chip exhibit | `ChipExhibit.tsx` coordinates Motion springs, scrolling, pointer input, the manual layer control and reduced motion. `chipScene.ts` builds and lights the Three.js geometry and releases GPU resources on unmount. `SiliconPlate.tsx` renders the fallback. All three files live in `frontend/src/components/`. |
| QA | The [original QA report](docs/QA-2026-11-29.md) records the baseline before the redesign. The subsequent layout pass checked six routes at 390, 768, 1024 and 1440 px. Generate and Audit fit at all four widths. CodeMirror fields now have accessible names. A full accessibility rescan remains open. |

## Review on a fresh checkout

1. Follow the [local setup](README.md) for Python and the native verification tools. Run `npm ci` and `npm run build` from `frontend/`. Start the app from the repository root with `.venv/bin/python -m backend.cli serve`. Audit works without an Agnes key.
2. Open Overview. Scroll past the chip, move the pointer across it, then select **Inspect layers** and **Assemble chip**. Check that reduced motion suppresses automatic movement and that disabling WebGL displays the static chip. Navigate away and back to check scene cleanup.
3. At 390 px, select the weak counter preset in Audit and inspect a missed bug. Repeat with the strong preset. The original QA pass observed 5/31 and 31/31 bugs caught respectively. Verify the editors scroll internally and the page fits the viewport.
4. Run `.venv/bin/python -m pytest -q` from the repository root. For Generate, use the labelled offline mode to review the workflow without using model quota.

## Merge considerations

The lazy-loaded 3D scene adds about 133 kB gzipped. Chrome covered the WebGL, fallback and reduced-motion paths. Safari, Firefox and physical mobile GPU performance still need review. Taste Skill was a local design aid. The runtime dependencies are Three.js and Motion for React.

The earlier live Generate checks exposed a multiword-title failure and a model repair that exhausted its response budget. Source edits also reverted after switching tabs. Track those separately from the UI merge. Public access still requires isolation for submitted Python, authorization for run data and spending controls. The QA report gives the affected paths and evidence.
