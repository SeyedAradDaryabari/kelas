# Classroom

A responsive online-classroom frontend built with React, Vite, and the Jitsi Meet IFrame API.

## Features

- Create a meeting or join with a meeting code
- Mobile-responsive dashboard and meeting layout
- Jitsi audio/video meetings
- Microphone and camera controls
- Meeting invite link copying
- Participant list
- Teacher-style tools for mute-all and removing participants (subject to Jitsi moderator permissions)
- GitHub Pages deployment workflow

## Run locally

Install Node.js 20 or newer, then:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Publish with GitHub Pages

1. Create a GitHub repository named `classroom`.
2. Upload all project files to the repository's `main` branch.
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **GitHub Actions**.
5. Open the **Actions** tab and wait for `Deploy Classroom to GitHub Pages` to finish.
6. Your site will be published at `https://YOUR-USERNAME.github.io/classroom/`.

If your repository has a different name, change `/classroom/` in `vite.config.js` to `/<YOUR-REPOSITORY-NAME>/`.

## Important: meeting roles and moderation

This is a frontend starter. It marks the browser session that created a room as the teacher in that same browser, and other visitors joining by invite link as participants. That local marker is **not secure authentication** and does not prove teacher identity to Jitsi.

Jitsi assigns actual moderator permissions on its server. The public `meet.jit.si` service may not make the room creator a moderator in every situation, and moderator-only commands (mute-all, kick) will only work when Jitsi grants the current user those permissions.

For a real school deployment where the creator must always be the teacher, use a Jitsi deployment configured with JWT authentication (or another trusted token service). A small backend must issue signed, short-lived JWTs and authorize the room creator as moderator. Never put a JWT signing secret in this GitHub frontend.

## Notes

- Camera and microphone access require HTTPS (GitHub Pages provides HTTPS) or localhost.
- The first time you enter a meeting, allow camera/microphone permissions in your browser.
- Meeting room codes are random room names, not private passwords. Anyone with the invite link can attempt to join.
- The default Jitsi service is public infrastructure. For production classes, review its current terms, privacy, availability, and moderation policies.
