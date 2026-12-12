# Open Work

A private career accountability dashboard for small groups. Members can read the group’s goals and check-ins and edit their own. Each person can add calendar-quarter goals, record weekly tasks under goals or as standalone tasks, and set up custom weekly trackers with numeric targets.

## Run locally

Use Node.js 22.12 or newer and a running MongoDB instance. The default connection uses a local MongoDB server. You can also put a hosted MongoDB connection string in `.env`.

```sh
npm ci
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Paste the generated value into `SESSION_SECRET` in `.env`, then start both services.

```sh
npm run dev
```

Open [the dashboard](http://localhost:5173). It opens on a sample board with browser-local edits. Use the sidebar on desktop or the bottom tabs on phones to switch between views. The Dark mode toggle under Profile → Appearance saves your preference in the current browser.

- **Overview** shows each member’s task completion for the selected week, month, and quarter, along with group progress.
- **Weekly updates** contains goal-linked and standalone tasks, check-in notes, and weekly tracker settings and values.
- **Quarterly updates** is where contributors and owners edit their goals for a selected calendar quarter.
- **Year summary** shows your annual totals and expandable sections for all four calendar quarters. Each quarter includes your goals, tasks, tracker totals, and reflection, plus a separate member progress area. The reflection opens in the final week and can be edited afterward. Use Monthly activity to browse weeks and see their task completion colors.
- **Projects** gives each board a Kanban and list view for shared work. Board owners create projects and manage assignments. Assignees update their own task status, and their open project tasks appear on Overview.
- **Profile** is where you edit your display name, short bio, and photo, sign out, or delete your account. Your profile details are visible to members of boards you share.
- **Boards** lists the boards you can open on Overview and lets you create, join, or leave one. Owners can delete their board. Owners can generate single-use contributor codes that expire after seven days. Existing board members and unexpired invitations use contributor access unless the member owns the board.

| Role | Access |
| --- | --- |
| Contributor | Read the board and edit their own goals and check-ins |
| Owner | Contributor access plus renaming the board, creating invitation codes, removing contributors, and deleting the board |

Leaving or being removed deletes the departing member’s updates for that board. Deleting your account removes your profile and check-ins, deletes the boards you own, and removes you from other boards. Normal deletion forms show the affected data before asking you to confirm.

During each catch-up, review the selected week’s commitments, then use the next-week arrow to record new ones. Turn on **Repeat weekly** for a goal-linked task to carry it into later weeks of the same quarter. Each repeat starts unchecked. Uncheck the repeat option or remove the task and save to stop future copies. In Weekly updates, use **Add metric** to set a name and target you can reuse every week. Record the selected week’s completed amounts in the check-in. New weeks start at zero. Task completion shows completed tasks divided by all saved tasks for the calendar month and quarter. Months use the week ending date and quarters use the week starting date. Existing goals from before quarterly tracking are carried into the current quarter the first time they load.

## Architecture

- `frontend/` contains the React views and Vite development server.
- `backend/models/` contains Mongoose schemas for users, boards, and weekly entries.
- `backend/controllers/` handles account, board, and check-in operations.
- `backend/routes/` defines the HTTP API. Authentication and board membership checks gate private requests.
- Accounts can belong to multiple boards. Joining a board grants visibility into its entries. The API derives write ownership from the signed-in session.

## Serve a production build

```sh
npm ci
npm run build
NODE_ENV=production npm start
```

Serve the Express app behind HTTPS and supply production MongoDB and session credentials through environment variables. Production session cookies require HTTPS. Use the same browser origin for the frontend and API. For a public deployment, configure request limits at the hosting layer, especially on signup and sign-in.


## Password recovery

Set the following environment variables on the web service to deliver password reset emails.

- `PUBLIC_APP_URL` is the HTTPS origin users open for Open Work, such as your Render URL.
- `RESEND_API_KEY` is a sending API key.
- `PASSWORD_RESET_FROM` is a sender from your verified Resend domain, for example `Open Work <account@example.com>`.

Users can request a reset from the sign-in screen. Links expire after 30 minutes, are single-use, and sign out old sessions after a successful reset. New passwords accept 6–128 characters, and sign-in and reset attempts have rate limits.

### Vercel frontend

`vercel.json` builds the Vite app into `frontend/dist` and proxies `/api/*` to the existing Render service. Render supplies the server environment variables and connects to MongoDB Atlas. The browser keeps calling `/api` on the Vercel origin, so its session cookie applies to the Vercel site. The welcome page and browser-only demo load independently of Render. Sign-in and other API requests can still wait for Render to wake after inactivity.

### AI wrap-ups

Year Summary offers a private AI recap in each quarter drawer from the final week onward. End-of-year recaps can be generated once per member and board for the selected year, during December (UTC). Saved recaps remain readable afterward. Generation uses excerpts from the signed-in member’s own saved data and requires an explicit click.

To enable generation, set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN` on Render, which serves the API. Create a scoped Workers AI token and keep the Cloudflare Workers project on the Free plan to stop generation at the free quota. The Vercel frontend needs no AI credentials.
