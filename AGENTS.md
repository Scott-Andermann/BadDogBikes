# Agent guide

## Process

Every change passes four stages in order. "The user" is the person who asked for the work.

1. **Manager**: plans, designs the architecture and sets the main features from the user's input. Present a summary of the work to the user, along with any UI/UX suggestions and feature ideas. **Approval:** the user signs off before any other stage starts, and before any suggestion is built.
2. **Security**: reviews the plan for security best practice, external surfaces and ways the software could be compromised. Concerns go back to Manager. A risk that would compromise what the plan intends goes to the user, who decides how to proceed. **Approval:** every concern is handled.
3. **Coder**: the senior engineer. Builds the approved plan, including file organisation and dependencies. **Starts only with:** sign-off from both Manager and Security.
4. **Quality**: tests the change comprehensively. Problems go back to Coder to fix. **Approval:** Quality passes the change. Nothing merges without it.

## Pointers

- [GLOSSARY.md](GLOSSARY.md): the domain words. Use them in code, issues and PRs.
- [docs/adr/](docs/adr/): decisions already made. Read the ones that touch your change.
- [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md): read before changing a screen.
- [CODING_STANDARDS.md](CODING_STANDARDS.md): read when reviewing a change.
- [verify-project](.claude/skills/verify-project/SKILL.md): how to run the app and check its journeys.
- [ci.yml](.github/workflows/ci.yml): the checks CI runs. Pass them before opening a PR.
- [PR screenshots](.github/pr-evidence/README.md): read before adding an image to a PR.

## Conventions

- Test in the browser first: the web build in Chrome, before any simulator or phone.
- This repository is public, including its commits, PRs and screenshots. Keep personal data and secrets out, and use made-up Rides in screenshots and sample data.
