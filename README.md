# Clash of Ages

A historical warrior and army battle simulator with a dramatic "military lab" look. Pick two fighters, run the sim 1,000 times, watch who wins. ("Clash of Ages" is a placeholder name.)

## Run it

```bash
npm install
npm run dev        # open the URL it prints
npm run validate   # check every warrior/army data file
```

## Add content

In Claude Code, run `/add-warrior <name>` or `/add-army <name>`. Claude researches the fighter, writes the JSON into `data/`, validates it and balance-checks it against the existing roster.

## What works now

**Milestone 1 — skeleton + data**
- Vite + TypeScript app with a lab-style main menu (Duel, Battle and Archive are placeholders for later milestones).
- zod schemas for warriors and armies (`src/data/schemas.ts`). Every file in `data/` is validated at load time.
- A broken or invalid data file shows a red "DATA FILE REJECTED" panel listing each problem. The rest of the roster still loads.
- 4 warriors: Spartan Hoplite and Roman Legionary (hand-made), Samurai and Viking Berserker (added with `/add-warrior`).
- 1 army: Hannibal's Carthaginian Army (added with `/add-army`).
- `/add-warrior` and `/add-army` slash commands in `.claude/commands/`.

See `HANDOFF.md` for the full plan and next milestones.
