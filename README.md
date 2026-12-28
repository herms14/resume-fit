# Resume Fit

A personal Chromium extension (Chrome, Edge, Brave) that rates your fit for a job posting and tailors your resume to it, using your own OpenAI API key.

## Install
1. `npm install`, then `npm run build`
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**
3. Choose **Load unpacked** and select `.output/chrome-mv3`
4. Pin Resume Fit, open a LinkedIn job, click the icon

After changing code, build again and press the reload arrow on the extension's card.
Do not remove the extension to update it: that deletes your saved profile and history.

## Commands
- `npm run build`: build the extension
- `npm test`: run all tests (build first; needs `npx playwright install chromium` once). LinkedIn and OpenAI are faked.
- `npm run typecheck`

## Layout
- `src/core/extract.ts`: reads the job page. **Edit this if LinkedIn changes its layout.**
- `src/core/prompts.ts`: instructions sent to the AI
- `src/core/score.ts`: score maths (must-have 3, nice-to-have 1; met 1, partly met 0.5)
- `src/core/guard.ts`, `draft.ts`: checks for unsupported claims, and final resume assembly
- `src/ai.ts`: OpenAI calls and the model list
- `src/export/`: Word and PDF
- `src/ui/`: side panel screens

## Privacy
The profile, history and API key are stored unencrypted in the browser profile. Resume and job text go to OpenAI. Email and phone are removed first, and name, location and links are left out of analysis and tailoring, but the first import does include them.
