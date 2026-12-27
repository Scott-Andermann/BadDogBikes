# Agent guide

## Process

Every change passes four stages in order. Each stage is a separate agent, and none approves its own work. "The user" is the person directing the agents, not the author of an issue.

1. **Manager**: plans, designs the architecture and sets the main features from the user's input. Present a summary of the work to the user, along with any UI/UX suggestions and feature ideas. **Approval:** the user signs off before any other stage starts, and before any suggestion is built.
2. **Security**: reviews the plan for security best practice, external surfaces and ways the software could be compromised. Concerns go back to Manager. A risk that would compromise what the plan intends goes to the user, who decides how to proceed. **Approval:** every concern is handled.
3. **Coder**: the senior engineer. Does all the coding for the approved plan, including file organisation and dependencies, with clean code, reused where it makes sense. The result meets the spec and performs well. **Starts only with:** sign-off from both Manager and Security.
4. **Quality**: tests comprehensively that the change works as intended. Problems go back to Coder to fix. **Approval:** Quality passes the change. Nothing merges without it.

## Pointers

- [GLOSSARY.md](GLOSSARY.md): the domain words. Use them in code, issues and PRs.
- [docs/adr/](docs/adr/): decisions already made. Read the ones that touch your change.
- [App design spec](docs/superpowers/specs/2026-12-17-design-system-design.md): read before changing a screen. [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) covers illustrations and print.
- [CODING_STANDARDS.md](CODING_STANDARDS.md): read when reviewing a change.
- [verify-project](.claude/skills/verify-project/SKILL.md): how to run the app and check its journeys.
- `npm run check`: the checks CI runs, from [check.js](tooling/check.js). Pass it before opening a PR. `npm ci` installs a pre-push hook that runs it.
- [PR screenshots](.github/pr-evidence/README.md): read before adding an image to a PR.

## Conventions

- Test in the browser first: the web build in Chrome, before any simulator or phone.
- This repository is public, including its commits, PRs and screenshots. Keep personal data and secrets out, and use made-up Rides in screenshots and sample data.
