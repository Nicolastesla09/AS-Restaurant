# Mini Phoenix — task files

Work through these in order. Each file is self-contained: goal, inputs, steps, files, Definition of Done (DoD) and what to report. Read `AGENTS.md` and `spec/as_restaurant_v4_full_plan.md` first.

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

M1 and M2 can run in parallel. M4 and M5 can start as soon as M1 fixes the layout and marker names, and they can run alongside M3.

## Prompt template for Antigravity / Gemini

```
Read AGENTS.md, spec/as_restaurant_v4_full_plan.md and spec/tasks/M<n>.md.
Do task M<n> only. Before coding, restate its DoD and list the files you will touch.
Commit after each step as "M<n>: ...". Run lint, build and tests after each step.
Stop and ask if anything in the task conflicts with the plan or needs a decision from Son.
Finish with the report described at the end of the task file.
```

## Decisions still open (plan §14)
Corner coordinates, hero art route (artist vs AI-assisted), 3D real-time vs pre-rendered 2.5D, reference photos, menu for the gift, dialogue review, music, gift hosting and letter delivery. Tasks that need one of these say so and use the listed placeholder until Son decides.
