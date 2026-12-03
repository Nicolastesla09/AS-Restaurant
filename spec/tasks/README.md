# Mini Phoenix — task files

Work through these in order. Each file is self-contained: goal, inputs, steps, files, Definition of Done (DoD) and what to report. Read `AGENTS.md`, `spec/as_restaurant_v5_roles_plan.md` (wins over v4 where they conflict) and `spec/as_restaurant_v4_full_plan.md` first.

| File | Milestone | Agent | Depends on |
| --- | --- | --- | --- |
| [M0.md](M0.md) | Repo hygiene & skeleton | Integrator | — |
| [M1.md](M1.md) | Corner blockout (OSM → Blender → glTF → app) | Blender + Render | M0 |
| [M2.md](M2.md) | Simulation core | Sim | M0 |
| [M3.md](M3.md) | Actors in the blockout | Render | M1, M2 |
| [M4.md](M4.md) | Art pass 1: environment | Blender | M1 |
| [M5.md](M5.md) | Art pass 2: characters & vehicles | Blender / artist | M1 |
| [M6.md](M6.md) | Feedback & story | Render + UI | M3 |
| [M7.md](M7.md) | Rehearsal UI | UI + Sim | M2, M3 |
| [M8.md](M8.md) | Polish, accessibility, performance | All | M4–M7 |
| [M9.md](M9.md) | Remove the legacy scene | Integrator | M8 |
| [M10.md](M10.md) | Full-screen simulator (and HUD split) | UI | M9 |
| [M11.md](M11.md) | Loan Anh and Son take turns: posts, rotation, names, staff labels | Sim + UI + Render | M9 |
| [M12.md](M12.md) | The dining room: layout, art, markers, interior view | Blender + Render | M11 |
| [M13.md](M13.md) | Dine-in lifecycle: queue, order, seat, serve, check, leave | Sim + Render | M12 |
| [M14.md](M14.md) | Role play I: command log, control, picking, labels, dialog, follow camera, cook and cashier | Sim + Render + UI | M13 (M10) |
| [M15.md](M15.md) | Role play II: owner, walk-in guest, car guest; acceptance, performance, docs | Sim + UI + QA | M14 |

M1 and M2 can run in parallel. M4 and M5 can start as soon as M1 fixes the layout and marker names, and they can run alongside M3.

M0–M8 are done (`main` at `6b30259`). The v5 milestones land one at a time with green CI after each. M10 and M11 only depend on M9 and may run in either order; everything after M11 is sequential. Each v5 task names its plan sections as "v5 §n".

## Prompt template for the coding agent

```
Read AGENTS.md, spec/as_restaurant_v5_roles_plan.md, spec/as_restaurant_v4_full_plan.md and spec/tasks/M<n>.md.
Where v5 and v4 disagree, v5 wins.
Do task M<n> only. Before coding, restate its DoD and list the files you will touch.
Commit after each step as "M<n>: ...". Run lint, build and tests after each step.
Stop and ask if anything in the task conflicts with the plan or needs a decision from Son.
Finish with the report described at the end of the task file.
```

## Decisions still open
- v4 §14: corner coordinates, hero art route (artist vs AI-assisted), reference photos, menu for the gift, dialogue review, music, gift hosting and letter delivery.
- v5 §15: Loan Anh's owner mark (placeholder: key icon) and who cooks first when the shop opens (placeholder: Loan Anh).

Tasks that need one of these say so and use the listed placeholder until Son decides. v5 §15 also lists the decisions already taken in the plan (Son may override them in review; they do not block work).
