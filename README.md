# iYTDB

**iYTDB** is a personal tracker for the YouTube videos you watch — think of it as a
Letterboxd/Netflix-style history for YouTube.

## Planned features

- Total time spent watching YouTube
- Time spent per creator, and how many of their videos you've watched
- Remembering where you left off in a video and offering to resume
- A watch diary: when you watched what, with optional ratings, likes and notes
- Import/export so your history can move between devices

## Repository layout

```
packages/
  core/        shared domain model, tracking logic, statistics and storage
apps/
  extension/   browser extension that records what you watch on youtube.com
  app/         installable app (desktop & mobile) with the full dashboard
```

## Development

```bash
npm install
npm test
```
