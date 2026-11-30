# Design and 3D tools used for Flat Finder

The project owner asked for these eight open-source repositories to be installed and used. All are MIT licensed
(realworld-design-patterns has no licence file and is used as reading only). Their agent skills that fit this project are
installed in `.claude/skills/` (each with its licence), so Claude Code sessions in this repository can use them.

| Repository | What it is | How Flat Finder uses it |
|---|---|---|
| [deveshpunjabi/3d-website-skill](https://github.com/deveshpunjabi/3d-website-skill) | Agent skill for 3D and animated websites | Installed (`3d-website-architect`). Its performance budget guided the speed work: lazy-loaded 3D, a JS budget, pixel ratio capped at 2, render on demand. |
| [freshtechbro/claudedesignskills](https://github.com/freshtechbro/claudedesignskills) | Skills for three.js, web 3D integration, Blender to web | Installed (`web3d-integration-patterns`, `threejs-webgl`, `blender-web-pipeline`, `lightweight-3d-effects`). The landmark and marker layers follow its patterns: one shared GL context, models compressed and loaded on demand, frame loops that stop when idle. |
| [pascalorg/editor](https://github.com/pascalorg/editor) | Open-source 3D building editor with an MCP server | Skills installed (`pascal-3d`, `architect`). Its headless server cannot export GLB yet (`export_glb` reports not implemented), so it is not part of the build; use it in the Pascal editor to design buildings by hand. |
| [jscad/OpenJSCAD.org](https://github.com/jscad/OpenJSCAD.org) | Parametric 3D modelling in JavaScript | Used: `web/scripts/design-markers.mjs` designs the 3D house-on-a-pin marker with `@jscad/modeling`. |
| [Uxcel-Lab/product-skills](https://github.com/Uxcel-Lab/product-skills) | Product and UX skills | Installed (`cards`, `search`). The Contacts section follows its card guidance: one topic per card, clear hierarchy, restrained styling. |
| [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) | Diagram skill (HTML/SVG/PNG) | Not vendored here (its assets are 6 MB); install it from its repository to draw architecture diagrams of the pipeline. |
| [vahidvdn/realworld-design-patterns](https://github.com/vahidvdn/realworld-design-patterns) | Software design patterns in TypeScript | Reading only. |
| [iusztinpaul/designing-real-world-ai-agents-workshop](https://github.com/iusztinpaul/designing-real-world-ai-agents-workshop) | Workshop on designing AI agents | Reading only; nothing in Flat Finder runs an AI agent. |
