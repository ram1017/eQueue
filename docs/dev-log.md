# Dev log

What we built, what went wrong, and how we fixed it. Newest entry first. Written for someone learning NestJS, Redis and Postgres: each entry explains new ideas in plain words.

Entry template: **Built** · **New ideas** · **Challenges and fixes** · **Decisions to review** · **Your next steps**.

---

## 2027-01-01 · The host decides how many people per booking

### Built
- **New events start at 1 person per booking**, and the host can set any number. The old limit of 10 is gone.
- The only ceiling left is 1,000,000, to catch typing mistakes.

### New ideas
- **One place for a limit:** the form and the API both read `EVENT_LIMITS` in `packages/contracts`, so one line changed the rule in both. Postgres already accepted any size: no migration.

### Challenges and fixes
- **Screens made for small groups:** the host's ticks for a party of 100 now scroll in their own box, and the app's small bars show only up to 10 people.
- **Big numbers on the web tracker** ran into each other ("2602" and "1301"). Four digits or more now use a smaller size.

### Decisions to review
- **Over 100 people in one booking, there are no tick buttons:** Next counts the whole party as served.
- One booking for 100 puts 100 people in front of everyone behind it. That is the host's call when they set the maximum.

### Your next steps
- Create an event with a maximum of 100, book for 100, and watch the next person's number.

## 2027-01-01 · The host lets people in one by one (web and API)

### Built
- **A button per person.** When the host presses Next and Vivek's booking for 3 is called, the host's page shows **1, 2 and 3**. The host ticks each person as they come in, in any order. A second tap undoes a wrong one.
- **Everyone behind sees the number drop by one** with each tick, on web and app, within about a second.
- **Next closes the booking:** ticked people count as served, the others as no-shows. If the host ticks nobody, everyone counts as served, so hosts who don't want to tick can ignore the buttons.
- New API route: `POST /events/:id/queue/:bookingId/admit` with `{ person, admitted }`.

### New ideas
- **Optimistic update:** the tick shows the moment you tap, before the server answers. If the server refuses, it goes back and says why.
- **Two hosts at one door:** each tick is one Redis script, so two phones ticking at the same moment never lose each other's tick.

### Challenges and fixes
- **"No-show" made no sense once someone was in.** The button now hides after the first tick, and the API refuses it too (`ALREADY_ADMITTED`).
- **The learned pace** now divides by the people who really came in, not by the size of the booking.

### Decisions to review
- **The order stays first come, first served** (your choice): the host can tick only the booking being served, not someone further back.
- **Ticks live in Redis only**, until Next. Postgres keeps the booking as "served" but not which people came. Saving that comes with the QR or code per person (`docs/improvements.md`, item 11).
- If Redis loses its data in the middle of a booking, that booking's ticks are gone and the host ticks again.

### Your next steps
- Try it with a booking for 3: open the host page on a laptop and the tracker on a phone, and tick.
- Then release phase 1: `docs/deploy.md`, from step 1.

## 2027-01-01 · People, not groups (web, app and API)

### Built
- **The "groups" change is undone.** No "groups ahead", no "Groups in line", no "Minutes per group". New events went back to 4 people per booking (changed to 1 in the entry above).
- **Every number now counts people.** Three groups of 2 in front of you say **"6 people ahead"** (the code said 3 before, although the README always said "sum of group sizes"). The same goes for "in queue" on the event page, event cards and hosted events.
- **The host's page counts people too:** waiting, served and no-shows. A row says "3 people", not "Group of 3".
- **The boxes in front of you are people:** one box each, on web and app.
- **Kept from yesterday:** the live tracker, and "Paused" on the web event page.

### New ideas
- **One number, used twice:** "9 in queue" on the event page is exactly what the next person sees as "9 people ahead" after joining. Before, the two came from different counts and the waits disagreed.
- **Lua script:** a small program that runs inside Redis in one go, so nobody can join halfway through the count. Joining now asks Redis for people, not for the place in line.
- **No slow counting:** Redis keeps running totals (joined, gone from the front, gone from the middle), so the answer takes the same time for 10 or 10,000 people. The old test that adds everyone up the slow way now checks these numbers too, after each of 400 random steps.

### Challenges and fixes
- **A closed event would have shown people in line:** closing empties the line but keeps the totals. An empty line now always counts 0.
- **The tracker stays still on the first Next:** the group in front is being served, so you still wait for the same people. The number drops when they are done.

### Decisions to review
- **The group being served is included** in "people ahead" until the host presses Next. That is what makes the wait right: 6 people × 2 min = 12 min.
- **Served and no-shows of events already running** mix old counts (bookings) with new ones (people).

### Your next steps
- Open one event on the web and on your phone, join with 2 or 3 people from different accounts, and compare the numbers.

## 2026-12-31 · The wait counts a group once (API and web)

**Undone on 2027-01-01** (entry above).

### Built
- **The wait is now per booking:** (bookings ahead + the one being served) × minutes per booking. A group of 10 takes the same time as a person alone, because the host lets a group in together.
- **The learned pace** follows the same rule: the time between two Next presses is one sample, no longer divided by the group's size.
- The create form and the host's page say **"Minutes per group"** when the event allows more than one person per booking, "Minutes per person" when it does not.
- The app needed no change: it shows the wait the API sends.

### New ideas
- **Moving average:** each serve pulls the pace 30% towards how long it really took, so one slow group does not ruin the estimate.

### Challenges and fixes
- The old rule also hid the wait for a minute after Redis lost data, until the people counts were rebuilt. The place in line is enough now, so the wait is there at once.

### Decisions to review
- **The people counts stay in Redis**, unused for now, so "time per person" can become a host's choice later without rebuilding them. If you never want that, they can go and the queue scripts get shorter.
- **The column is still called `min_per_person`** in Postgres. Renaming it needs a migration and changes nothing anyone sees.
- **One booking of difference:** the event page does not add the booking being served, the tracker does.

### Your next steps
- For events that allow groups, check the minutes you set: they now mean minutes per group.

## 2026-12-31 · People or groups ahead (API, web and app)

**Undone on 2027-01-01** (see "People, not groups").

### Built
- **The queue now says what it counts.** An event with one person per booking says "12 people ahead"; an event that allows more says "12 groups ahead". Same on the tracker, tickets, event page, event cards, the "Leave queue?" question and the host's page.
- **New events start at 1 person per booking** (it was 4). Under the field, the create form says what the queue will show.
- One-person events no longer show "Your group: 1".
- The web tracker's line under the boxes now says the lime box is *next to be called* (it said "being served now", which was wrong).

### New ideas
- **One rule, one place:** `queueUnit` in `packages/domain` picks the word. API, web and app may all use that package, so they cannot disagree.
- **Contract first:** a booking from the API now carries its event's `maxGroupSize`. The number was already in Postgres (`events.max_party_size`), so there is no migration.

### Challenges and fixes
- "groups ahead · ~1h 14m" squeezed the event's name on small phones. The wait now has its own line.

### Decisions to review
- **The event page and the tracker disagreed on the wait** for group events (12 min against 1h 14m): one counted bookings, the other people. Settled in the entry above.
- A one-person event still asks "How many of you?" with the number fixed at 1.

### Your next steps
- Create one event with 1 and one with 5 on the web, join both, and compare the words on web and phone.

## 2026-12-31 · Mobile: the live tracker (and "Paused" on the web)

### Built
- **The live tracker.** Lime rises up the whole screen as the line moves, with a liquid edge that ripples on every change. The big number rolls, the front dot pops out and the others move up.
- **Your turn:** the lime floods the screen, the panel drops away and your pass slides up (name, group, event code).
- **The panel** holds what the web page has: the line in front of you, Leave queue (asks first) and the booking's details. Before the host starts and while paused it says your place is kept.
- **Web fix:** a paused event now says "Paused" on the event page, not "Finished".

### New ideas
- **Two copies of the words:** one in lime and white, one in dark ink. The ink copy shows only where the lime is, so a number half under the lime is always readable.
- **Move, don't redraw:** the wave is a fixed shape that slides and stretches. That is cheap for a phone; drawing a new shape 60 times a second is not.
- **The lime comes to rest** a few seconds after each change. People wait here for a long time, and a wave that never stops would drain the battery.

### Challenges and fixes
- **A queue that had not started looked like "Your turn":** first in line filled the screen. The lime now stays low until the host starts, and only your turn covers the event's name.
- **Dark slivers under the wave:** the smaller wave did not reach down to the lime under it. Both waves now do.
- **Small phones and long names:** the pass covered the directions, and the lime cut through the venue. The words now measure the room they have.

### Decisions to review
- **The tracker is full screen**, without the top and bottom bars, so the lime can fill it. The arrow goes Home, as on the web.
- **"People ahead" counts bookings**, not people: three groups of 6 show as 3. Since 2027-01-01 it counts people: 18.
- **One web line is left out:** "The lime box is being served now". `ahead` does not include the group being served, so the first box is the next in line. Corrected on the web in the entry above.

### Your next steps
- Press `r` in the Expo terminal, open a ticket on Home, and press Next for that event in the web's host console until it is your turn.

## 2026-12-31 · Mobile: the event page

### Built
- **The real event page**, the same as the web's: stage, numbers, details, and the one thing to do (join, Notify me, open my place, or closed).
- **Your chosen motion:** the page slides in, the two numbers rise one after the other, the join card comes up from below. The number rolls and small bars light up as your group grows. The button fills with lime, ticks "You're in", then opens your place.
- It opens **inside the tabs**, so the top bar, bottom bar and "+" stay in place, like on the web.
- The page shell (glass top bar, scrolling, footer) moved out of Home into `src/components/app-page.tsx`, so both pages share it.

### New ideas
- **One clock for the entrance** (`src/features/event/entrance.tsx`): every moving part reads the same running time and works out its own position from it, so they always stay in step.
- **A tab without a button:** the event page is a screen of the tab navigator that the bar does not list. That is how it keeps the bars.

### Challenges and fixes
- **Tabs keep their screens.** An entrance that runs "when the page first appears" would run only once, so it runs on each visit and resets out of sight.
- **Leaving while joining:** the place is still taken, but the app no longer jumps to it if you have gone somewhere else.
- **The group number could lie:** typing 99 showed 99 but would have booked the limit. On a phone, tapping Join does not leave the field first. What shows is now what is booked.

### Decisions to review
- **A paused event** says "Paused" in the app. The web says "Finished" above a working Join button, which is a bug there (`apps/web/src/features/event/view-model.ts` had no case for `paused`). Fixed with the live tracker.
- An unknown code says "Event not found" with a button back to Home.

### Your next steps
- Press `r` in the Expo terminal, open an event from Home (a card, or by code) and join it. Check the motion, and that the keyboard does not cover the number field.

## 2026-12-31 · Mobile: the live connection

### Built
- **The app can now follow a booking live**, through the same route as the web (`GET /bookings/:id/live`). No API, database or package change.
- It connects again when the connection drops (after 1 s, then 2 s, 4 s… up to 30 s), closes when the app goes to the background or you leave the screen, and catches up when you return.
- **Tap a ticket on Home to try it.** The page shows plain live numbers for now; the real tracker replaces it.
- Tests for all of it, plus one API test that the live route accepts the app's token.

### New ideas
- **Server-Sent Events (SSE):** one answer that never finishes. The server keeps adding small text messages to it. Browsers read these with `EventSource`; phones have nothing for it, so `src/lib/live/sse.ts` does the reading.
- **Expo's `fetch`:** hands over an answer piece by piece while it arrives. A piece can end in the middle of a message, or even of a letter, so the reader keeps the unfinished part until the rest comes.
- **Silence means dead:** a phone that moves from Wi-Fi to mobile data is often not told that the old connection died. The API pings every 15 s, so after 40 s without anything the app gives up and connects again.

### Challenges and fixes
- **The app's 15-second time limit would have cut the stream.** It now covers only the wait for the answer to start.
- **Late messages:** something can still arrive on a connection that was just closed. Only the newest connection is listened to.

### Decisions to review
- This works only while the app is open. Telling someone whose app is closed needs push notifications.
- Leaving the screen closes the stream, so a phone holds at most one.

### Your next steps
- With `pnpm dev` and `pnpm --filter mobile start` running, open a ticket on your phone and press Next on the web's host console. The number should change at once. Then switch Wi-Fi off and on, and put the app in the background and come back.

## 2026-12-31 · Mobile: white flash fixed, glass bars, events near me

### Built
- **No more white flash when switching tabs.**
- **"Show events near me"** on Home, like the web (new package: `expo-location`). It asks for the location only on the tap, rounds it to about 1 km before sending, and never stores it.
- **Frosted glass** behind the top bar and the tab bar, like the web (new package: `expo-blur`). Scan and Me keep a solid bar until their real screens exist.

### New ideas
- **Navigation theme:** the navigation library draws its own background behind every screen. You give it colors through a theme (`src/components/navigation-theme.tsx`, taken from theme.css).
- **Blur target:** Android has to be told which view to blur, so each tab wraps its page in a `BlurTargetView` and hands it to the bars (`src/components/glass.tsx`).

### Challenges and fixes
- **The white flash:** that library background is near-white by default. It showed whenever a tab appeared a moment before its content was drawn, so only sometimes. Recording every frame on a slowed-down browser build showed 34 mostly white frames of 379 before the fix and none after.
- **A slow answer could replace the nearby list:** suggestions asked for earlier could arrive later. The loader now drops an answer that is older than what is shown.

### Decisions to review
- Android 11 and older get solid bars: blur is too slow there.
- A nearby list stays as it is when you switch tabs. Pulling down asks for the location again and renews it.

### Your next steps
- Stop and restart `pnpm --filter mobile start` (new packages), then check on your phone: switching tabs quickly, scrolling under the glass bars, and "Show events near me".

---

## 2026-12-31 · Mobile Home screen, the same as the web

### Built
- **The real Home tab in the phone app:** top bar with your initials, greeting, "Join a queue", the Upcoming / Search / Activity pill, your tickets by day, "A queue you don't want to miss", the "+" button and the footer. Texts sit within a pixel of the web at 412 and 360 wide.
- The motion too: the pill overshoots in the middle and squashes at the ends, the line under the top bar fills as you scroll, and the footer dots glide to the ring.
- It loads again when you open the tab, come back to the app, or pull down. If that fails, the old list stays with a banner.
- Search and Activity already have the same surroundings; their own content comes later. The event page, live tracker, Create event and footer pages open a "not built yet" screen.

### New ideas
- **Loader** (`src/lib/data/loader.ts`): a small box that holds what loaded last, when, and whether the latest try failed. The screen just draws the box.
- **State that dies with the session:** the loaded queues live inside the signed-in part of the app, so logging out throws them away and the next person never sees them.
- **Shared values:** Reanimated numbers that live on the phone's drawing thread. The three tabs share the pill's position, so it keeps sliding while the screen under it changes.

### Challenges and fixes
- **Cards overlapped in the browser build:** Reanimated's ready-made entrance animation takes the finished item out of the layout there (not on phones). `src/components/fade-up.tsx` does the same rise and fade by hand and behaves the same everywhere.
- **Dates:** the web uses the browser's date formatter, which varies between phones. India has one fixed offset, so the app adds it by hand; a test compares every month with the web's words.
- **Android cannot dash one side of a box,** so the ticket's perforated edge is drawn as a small SVG line.

### Decisions to review
- "Show events near me" is left out for now: it needs a new package, `expo-location`.
- The top bar is solid instead of blurred glass: blur needs a package too.
- The banner says "Can't reach eQueue" instead of "You are offline": the app only knows that the server did not answer.

### Your next steps
- Run `pnpm dev` and `pnpm --filter mobile start`, press `r` to reload, and compare Home with the web on your phone.
- Say yes or no to `expo-location`.

---

## 2026-12-31 · Mobile sign-in made exactly like the web

### Built
- **The three sign-in screens now match the web**, checked by measuring both at the same phone sizes: spacing, both green lights, text weights, the lime ring on the field, the card's shadow. Tab labels and icons got the web's size and weight too.
- In development, the Expo terminal now says which address did not answer and asks whether `pnpm dev` is running.

### New ideas
- **Free space shared by two rows:** the web page is a grid whose two halves split the spare height. In React Native, two boxes with `grow` do the same.
- **Blur without blur:** React Native has no blur that works on every phone, so the lights are drawn as gradients that fade the way a blur does (`src/features/auth/soft-disc.ts`).

### Challenges and fixes
- **"Can't reach eQueue" on the phone:** `pnpm dev` was stopped at that moment. The mobile app needs both running: `pnpm dev` and `pnpm --filter mobile start`.
- **Tapping a field could close the keyboard** (phone only). The focus ring's shadow was added on focus, and NativeWind rebuilds everything inside a box when that happens. Now the shadow is always there and only changes color.
- **The gradient and glow would not have shown on a phone,** though the browser looked right: NativeWind passed only one of the two colors. Found by running its phone code directly; the colors now arrive another way (`theme-colors.ts`).

### Your next steps
- Reload the app in Expo Go (press `r` in its terminal) and compare it with the web.

---

## 2026-12-31 · Sign-in for the phone app, step 2: the screens

### Built
- **Three screens like the web's:** email, 6-digit code (paste, resend timer, wrong-code shake) and name for new people. **Log out** is on the Me tab.
- **The session on the phone** (`apps/mobile/src/lib/auth/`): saved in the phone's encrypted storage, so you stay signed in after closing the app, also offline. When the API refuses the token, the app goes back to sign-in by itself.
- **API calls** (`src/lib/api/client.ts`): send the token, never cookies, and give up after 15 seconds.
- **Checks:** 38 mobile tests, lint and types; Android and iOS bundle; the whole flow clicked through in a temporary browser build against a real local API. **Not yet run on a real phone.**

### New ideas
- **expo-secure-store:** encrypted storage on the phone (Keychain on iPhone, Keystore on Android). Ordinary app storage is plain text.
- **Protected routes:** the root layout says which screens each person may see (signed out, no name yet, signed in). When that changes, expo-router moves to the right screen; no screen has to redirect.
- **A phone's "localhost" is the phone itself.** In development the app asks Expo for your computer's address and calls the web app there (`http://<computer>:3000/api`), which passes the call to the API.

### Challenges and fixes
- **Timers stop while you are in your mail app reading the code**, so a counting timer would be wrong on return. The resend timer compares with the clock instead.
- **Gradient text does not exist in React Native.** "Keep the moment." is drawn as SVG with the theme's colors. It vanished on the code screen at first, because two screens used the same gradient name; each now has its own.
- **A slow save could bring a session back after logging out.** Saves now run one at a time, in order.

### Decisions to review
- The short error texts and error class are copied from the web, because apps cannot import each other.
- The sign-in screen shows its field ready (lime ring) but opens the keyboard only when tapped; the code and name screens open it at once.
- A real app build needs `EXPO_PUBLIC_API_URL` (e.g. `https://your-domain/api`). Development needs nothing.

### Your next steps
- Try it on your phone: `pnpm dev` in one terminal, `pnpm --filter mobile start` in another, same Wi-Fi, scan the QR with Expo Go.
- Look at: the gradient heading, the glow, the keyboard not covering the button, and staying signed in after closing the app.

---

## 2026-12-31 · Sign-in for the phone app, step 1: the API

### Built
- **`POST /auth/app/verify`:** checks the emailed code like the web's route, then answers `{ token, me }` and sets no cookie.
- **Bearer check** (`apps/api/src/auth/bearer-auth.provider.ts`): every signed-in route now also accepts `Authorization: Bearer <token>`.
- **`POST /auth/logout`** ends whichever session the request came with: the browser's or the app's.
- The web's sign-in is unchanged. No migration, no new setting, no new package.

### New ideas
- **Bearer token:** a long random string the app sends with each request. Whoever holds it is signed in, so the app will keep it in the phone's encrypted storage.
- **Same table, two ways in:** the token points to a row in the Postgres `sessions` table, as the web's cookie does. Only the token's SHA-256 (a one-way fingerprint) is stored, so a leaked table cannot sign anyone in.
- **Provider (in `@nestjs/authentication`):** a class that answers "who sent this request?". The guard asks them in order: the cookie first, then the bearer token.

### Challenges and fixes
- **The package has no provider for this.** Its bearer classes are for JWTs and API keys, so ours is a small class on top of its session service.
- **The API did not start at first:** two providers cannot share the same order number. The bearer one is now number 1, after the cookie.
- **One old test can fail at random** in a full e2e run: `session-store.e2e-spec.ts` saves sessions dated in the past, and a sign-in in another test file, running at the same time, cleans up expired sessions. It passes on its own. Not fixed yet.

### Decisions to review
- App sessions last as long as web ones: 30 days at most, 14 days without use.

### Your next steps
- Review the API change. Then step 2: the email, code and name screens in the app.

---

## 2026-12-31 · Mobile app started: Expo shell with five tabs

### Built
- **`apps/mobile`** (Expo SDK 58): your fonts, the web's colors, and five tabs (Home, Search, Scan, Activity, Me) with placeholder screens.
- **The bottom bar** looks like the web's. New: a soft highlight slides to the tab you tap, bounces a little in the middle and stops exactly at both ends (`src/components/nav-highlight.tsx`).
- **Checks:** 6 tests, lint and types pass; Android and iOS both bundle. The tabs were also clicked through in a temporary browser build. **Not yet run on a real phone.**

### New ideas
- **Expo:** tools around React Native, which turns React components into real iOS and Android views. **Expo Go** is a ready-made app that opens your project from a QR code, with nothing to build.
- **Metro:** the bundler for React Native, like Turbopack for Next.js.
- **expo-router:** file-based routes like Next.js. `src/app/(tabs)/search.tsx` is the Search tab.
- **NativeWind:** Tailwind classes in React Native. Phones have no CSS, so classes are turned into native styles while bundling.
- **UI thread:** the highlight is animated by Reanimated on the phone's drawing thread, so it stays smooth while a screen is loading.

### Challenges and fixes
- **The bundle crashed on our stylesheet** (`failed to deserialize ... Specifier`). NativeWind's engine (rc.1) breaks with the CSS compiler Expo ships. Pinning that compiler in the app did nothing, because the engine uses Expo's own copy. Engine rc.2 fixes it. pnpm now warns that NativeWind asked for rc.1; that is expected.
- **Everything would have been about 12% smaller than on the web:** NativeWind counts 1rem as 14px. Set to 16px in `src/global.css`.
- **ESLint 10 crashed the React plugin's version detection:** the version is now stated in `eslint.config.mjs`.

### Decisions to review
- Two release candidates (NativeWind 5 and its engine) are pinned.

### Your next steps
- Run `pnpm install`, then `pnpm --filter mobile start`, and open it with Expo Go on your phone.
- Next: sign-in on mobile. It needs bearer tokens from the API, so a short plan comes first.

---

## 2026-12-30 · Deploy guide moved to Mumbai; roles from CloudShell

### Built
- **`docs/deploy.md` updated:** EC2, SQS, Lambda, EventBridge and Upstash now in **Mumbai** (`ap-south-1`); Neon stays in **Singapore**. Step 3 drops the IAM user; step 5 creates both roles (`equeue-server`, `equeue-worker`) with CloudShell commands; step 7b just reuses `equeue-worker`.
- Decisions and improvements docs updated to match. No code change.

### New ideas
- **AWS "project":** a new AWS account is now a project fixed to one region chosen from your address (India: Mumbai). The console shows no region selector, and a built-in policy blocks other regions.
- **CloudShell:** a terminal in the browser, already signed in to your account, with the `aws` command installed.
- **Instance profile:** the wrapper that lets an EC2 server wear an IAM role.

### Challenges and fixes
- **No region selector in the console:** the project is locked to Mumbai. Unlocking ("advanced features") can't be undone and removes the free plan's spend limits, so we stay in Mumbai.
- **Searching "IAM" opens the Projects page:** the roles are created from CloudShell instead; the project's guardrails don't block creating roles.
- **Neon has no Mumbai region:** Postgres stays in Singapore, ~60 ms per call (~0.1-0.25 s per page). Redis, used on every join, moves next to the API in Mumbai. If it feels slow, a Mumbai Postgres (e.g. Supabase) needs only a new `DATABASE_URL`.

### Your next steps
- Recreate Upstash in Mumbai if it was made elsewhere (it is empty).
- Run the step 5 commands in CloudShell; if any says `AccessDenied`, send me the message.

---

## 2026-12-30 · Deploy guide for the prototype; monitoring parked

### Built
- **`docs/deploy.md`**: step by step, in the order to do it: Neon, Upstash, AWS basics (cost alert), SQS, IAM role, the EC2 server (Caddy, web, API as services), the Lambda worker, the reconcile schedule, an end-to-end check, updates, pausing and removing.
- **Your choices:** web and API on one EC2 server (not Netlify), Upstash for Redis, everything in Singapore.
- **No code change was needed.** Checked: the worker packages for Lambda (66 MB, all five handlers load); the web app has no routes of its own under `/api`, so Caddy can send `/api/*` straight to the API; the API already trusts exactly one proxy (Caddy), so per-network limits see the visitor's real IP.
- **Monitoring and alarms parked** until a public launch: a note at the top of `docs/operations.md`, and a "Before a public launch" list in `docs/improvements.md`.

### New ideas
- **Reverse proxy (Caddy):** one program on the server that answers on ports 80/443, gets the HTTPS certificate by itself, and passes each request to the right app: `/api/*` to the API, everything else to the web app. To the browser it's one site, so the login cookie and the live stream behave as in development.
- **systemd service:** Linux's way to keep a program running: it starts it at boot and restarts it if it crashes.
- **IAM role:** permissions given to a machine instead of keys in a file. The server may send to the four queues and nothing else.
- **Pooled vs direct database URL:** the pooled one shares a few real Postgres connections among many clients (right for the API and Lambda); migrations need the direct one.

### Challenges and fixes
- **Netlify would have broken the live tracker:** its proxy buffers or cuts long-open streams (SSE), and the production cookie (`__Host-sid`) can't be shared with a separate API domain. One server behind Caddy avoids both with no code change.
- **Neon has no Mumbai region**, so everything goes to Singapore. The API's many database calls per request stay ~1 ms; visitors pay ~60 ms once.
- **Upstash's free tier (500K commands a month):** reconcile runs every 5 minutes instead of every minute.

### Your next steps
- Follow `docs/deploy.md` from step 1. Ask me at any step that doesn't match what you see in a console.

---

## 2026-12-29 · "People ahead" from running counts (your design): 10,000-person rush passes

### Built
- **The wait no longer adds up the line.** Before, every join and every tracker refresh fetched everyone in front of the person to add up their party sizes. Now the queue scripts keep running counts, and each read costs the same at place 10 or place 10,000:
  - `stats joined`: people who ever joined. Each booking keeps what it was when they joined (`peopleBefore` on `booking:{id}`).
  - `stats front`: people who left from the front (called by Next).
  - `gone:{eventId}` (new key): parties that left from the middle (Leave, Remove). It empties itself as the front of the line passes them.
  - People ahead = party being served + `peopleBefore` − `front` − middle leavers ahead of you. Exact, not an estimate.
- **Scripts changed:** JOIN, NEXT, LEAVE, REMOVE, CLOSE (`apps/api/src/queue/queue.service.ts`). A new read script, `POSITIONS_SCRIPT`, answers for one tracker or all trackers of an event at once (`positions`). The host console reads only its first parties (`hostLine`).
- **Reconcile** rebuilds the counts from Postgres after it put lost bookings back, and once for any line that never had them (`REBUILD_COUNTS_SCRIPT` in `packages/domain`). Until then a restored booking shows its place but no wait.
- **Load test** (`infra/load/README.md`), same 10,000-person rush on the old and the new code:
  - Before: 75% of joins got in, join p95 47.9 s, Redis sent the API **2.0 GB**.
  - After: **100%** got in, join p95 0.52 s, Redis sent **13.5 MB**. That's **99.3% less** (99.6% per join).
  - `run.sh` now prints how much Redis sent during the rush, and `rush.js` starts 1,500 virtual users up front (k6 was dropping joins with 300).

### New ideas
- **Running count:** instead of counting everything each time, keep a total and change it by the amount that changes (+3 when a party of 3 joins). Reading it is then one value.
- **Fold:** when the front of the line passes someone who left from the middle, they're ahead of everybody still waiting, so they move from the `gone` list into the single `front` number. That keeps the list short.
- **Brute-force test:** the new test runs 400 random joins, Nexts, leaves, removals and no-shows, and after every step compares the counts with the slow, obviously right sum. If any script forgets a count, it fails.

### Challenges and fixes
- **Booking records can't be written inside the scripts** (their key has no event hash tag, which a Redis cluster would need). So `peopleBefore` is written by the API right after JOIN, as the rest of the booking record already was, and by reconcile after a rebuild.
- **After a Redis loss, the counts restart from zero** while the line is restored. Reconcile rebuilds them inside one script that also reads the line itself, so a join at the same moment is still counted.
- **One API e2e test flaked once** (`session-store`, unrelated to the queue) when all suites ran together. It passed alone and on a full re-run.

### Decisions to review
- `gone:{eventId}` is a new Redis key (you approved it with the design).

### Your next steps
- Restart `pnpm dev`: the API and the worker both changed. The first reconcile run (within a minute) adds the counts to any event already open in your dev Redis; until then those trackers show the place without a wait.
- Commit when you're happy (I suggest one commit: `perf(queue): people ahead from running counts`).
- A 10,000-person rush still needs 2+ API instances in production (join p95 is 0.52 s on one process, just over the 500 ms target).
- **Record of everything achieved so far, plus the future list:** `docs/improvements.md` (added the same day).

---

## 2026-12-28 · Hardening: email-only sign-in, reconcile job, 10K load test, alarms; mocks and build files gone

### Built
- **SMS removed.** Sign-in is by email only (`POST /auth/otp/send {email}`), with no phone path left in contracts, API, web or domain. The profile's separate "alert email" stays, as you chose. The `users.phone` column stays too (no migration), so old phone-only rows still exist until a later cleanup.
- **Mock data deleted** (`apps/web/src/lib/api/mocks`). Tests that used it build their own fixtures (`apps/web/src/test/fixtures.ts`).
- **Build files out of git.** `tsconfig.build.tsbuildinfo` (in `apps/api` and `apps/worker`) is a cache TypeScript writes on every build to remember what it already compiled. It was committed, so every build showed it as "modified" in git, even when no code changed. It's now ignored (`*.tsbuildinfo` in `.gitignore`) and removed from git. The files stay on disk and builds work exactly as before.
- **Reconcile job** (`apps/worker/src/handlers/reconcile.ts`), every minute. It repairs any gap between Redis (the live line) and Postgres (the record):
  - Redis lost an event's line → saved bookings go back in line in their original order.
  - A "save this booking" job got lost → the booking is saved from Redis.
  - A "status changed" job got lost → Postgres takes the status Redis already has.
  - A closed event still has active bookings → they end as `left`.
  - Locally it runs on a timer inside the worker. On AWS an EventBridge schedule will call `lambda.reconcileHandler` (set up with the deploy).
- **Joins right after a Redis loss** go behind everyone saved: the API raises the place counter from Postgres first (test first, as the rules say).
- **Load test** (`infra/load/`): 10,000 people join one event in 60 s, every 5th keeps the tracker open, and the host presses Next every 2 s. It uses k6 in Docker. Results and findings are in `infra/load/README.md`.
- **Fixed:** joins from server actions now pass the visitor's IP to the API. Before, every visitor shared the web server's per-network limit of 300 joins a minute.
- **Monitoring plan** (`docs/operations.md`): the alarms to create at deploy, what each means, and what to check first. The worker logs JSON on Lambda, so the alarms can read the reconcile report.
- **Scaling notes** (`docs/scaling.md`): what to change as eQueue grows, and the signal for each (geo index, more API instances, Redis cluster…).

### New ideas
- **Reconcile:** a job that compares two copies of the same data and fixes the one that is behind. Here Redis is ahead (it decides first), so Postgres usually catches up to Redis. Only when Redis has lost something does data flow the other way.
- **Grace period:** a status change younger than 2 minutes may still have its job on the way, so the reconcile job leaves it alone. `statusAt` on each Redis booking record tells it how old a change is.
- **Lock (`SET key value NX EX 300`):** "set only if it doesn't exist, expire in 5 minutes". The first run gets the lock and others skip. If a run crashes, the lock expires by itself.
- **Load test:** many fake users hitting the app at once, to find what breaks before real users do. **k6** is the tool, and **p95** means "95% of requests were faster than this".
- **O(N²):** each new person's request does work proportional to the line in front of them, so the total grows with the square of the crowd.

### Challenges and fixes
- **The 10,000 rush fails on one API process.** About 45 joins a second get through, against the 170 asked for. p95 reaches 44 s and 31% of joins time out. Two causes:
  - **Each join reads everyone in front.** Each join and tracker read adds up everyone's party size in front of the person (`liveState`). The CPU profile shows that read as the biggest single cost, and it grows with the line.
  - **One Node process uses one CPU core,** about 170 requests a second at most.
  - **What held:** nothing was lost or duplicated, the dead-letter queue stayed empty, and all trackers stayed connected.
  - **Not fixed yet:** the fix changes the queue's read path, so it waits for your go (see "Decisions to review").
- **`head` closing a pipe stopped the run script** (`pipefail`). Fixed with `|| true` on that one line.
- **Reconcile must not put a served person back in line.** Between "Redis ended the booking" and "Redis marked the booking record", the booking briefly looks active but is missing from the line. The job therefore restores only bookings Redis has no record of at all.

### Decisions to review
- **Constant-time "people ahead"** (load-test finding 1): exact for the first 50 parties, an average party size further back. It only affects the wait estimate, and the place number stays exact. It changes the queue scripts, so it needs your OK.
- **Two or more API instances** in production for rushes above ~150 joins a second.

### Your next steps
- Add to `.env.example` (I'm not allowed to edit it), under the worker:
  `REDIS_URL` is already there for the API; the worker reads the same one. New: `RECONCILE_INTERVAL_SEC=60`.
- Restart `pnpm dev`: the worker now connects to Redis and runs reconcile every minute (one log line each time).
- Decide on the "people ahead" fix, then re-run `infra/load/run.sh`.
- Commit, in separate commits (I can propose the messages).

---

## 2026-12-28 · F7: search, suggestions, profile numbers; old API process that never exited

### Built
- **Search (`GET /events?q=`)** is real.
  - It finds events whose name or place contains what you typed, in any case, or whose code starts with it. An exact code comes first.
  - It tolerates typos: from 3 characters, a word close enough also matches, so "cofee" finds "Coffee". This uses `word_similarity` from pg_trgm with a 0.55 cut-off, which I measured on real pairs. Exact text matches always rank above close ones.
  - Drafts and finished events never show.
  - An empty search lists open events, shortest wait first.
- **Suggestions (`GET /events/discover`)** are real. The rules live in `packages/domain/src/discover.ts`:
  - **Trending:** 10 or more people waiting.
  - **Opening soon:** a saved event whose queue opens within 48 hours.
  - **Nearby:** within 10 km. Only after you tap "Show events near me" on the home screen. The browser asks for your location then, rounds it to about 1 km, and sends it once. Nothing stores it.
  - Never your own events, and never ones you're already in.
- **Profile numbers** come from a new route, `GET /me/stats`, counted in Postgres. They used to be counted from the lists, which stop at 50 past bookings.
- **One rate limit for search and suggestions together:** 60 a minute per person, 600 a minute per network.
- **Migration `0005_events_search`:** turns on the `pg_trgm` extension and adds three indexes to `events`.
- **Fixed:** an old API process that never exited (see below).

### New ideas
- **Trigram index:** Postgres splits text into 3-letter pieces ("caf", "afe"…) and indexes them. Then "contains `cafe`" can use the index instead of reading every row.
- **Extension:** an optional feature that ships with Postgres and is switched on with `CREATE EXTENSION`. `pg_trgm` is one, and Neon supports it.
- **Trigram similarity:** how many 3-letter pieces two texts share, from 0 to 1. `word_similarity` compares your query with the best-matching part of a longer name, which suits a search box.
- **Haversine:** the formula for the straight-line distance between two map points on a sphere.

### Challenges and fixes
- **The live stream kept failing with "Connection is closed", and new routes answered 404.** When the API restarted after a code change, the old process ran its shutdown and closed its Redis live connection. It then waited for one HTTP connection that never finished: a live stream that failed during shutdown was never ended, and the web server's proxy held on to it. So the old process lived on for hours. The proxy's reused connection still reached it, so you got old code and a broken live connection.
  - **Fix:** the API now closes all connections on shutdown (`forceCloseConnections`, in `apps/api/src/app-options.ts`).
  - **Test:** a new e2e test holds a response open and checks that shutdown still finishes. It fails without the fix.
- **An intermittent failure:** one full e2e run had a session-store test fail. It passed on its own and on two more full runs. F7 doesn't touch sessions. If it comes back, investigate it.

### Decisions to review
- Suggestions rank the 200 soonest events. That's fine for one city. Many cities would need a geo index.
- Search returns the 30 best matches with no "more" button.

### Your next steps
1. Stop the old API process, which is still running from 09:41: `kill 15435`.
2. Run `pnpm db:migrate` (migration `0005_events_search`).
3. Restart `pnpm dev`.

---

## 2026-12-28 · F6: leaving a queue

### Built
- **`POST /bookings/:id/leave`:** the Leave button now works on real bookings.
  - Someone waiting is taken out of the line, and everyone behind them moves up one place.
  - Someone being served frees the "now serving" slot, and the host presses Next for the next person.
  - It counts as neither served nor no-show, and the person can join the same event again.
- **After leaving,** trackers and the host page update at once (one live message). The worker marks the row `left` in Postgres a moment later.
- **Fixed:** the profile's alert-email box refused an address with spaces around it. The server now trims it and lower-cases it.

### New ideas
- **Checking "this exact booking":** the Redis script only acts if the person's active booking is still the one asked about. A stale Leave tap from an old tab, after a rejoin, can't remove the new booking.

### Challenges and fixes
- None new. The F5 test suites ran after your migration: 70 of 71 passed, and the one failure was the email trimming above.

### Decisions to review
- Leaving while being served doesn't call the next person automatically. The host presses Next, the same as after a no-show.
- The past tab still shows the latest 50 bookings with no "load more". Paging can come later.

### Your next steps
- Try it: join an event from your phone, then leave. The host page should drop you right away.

---

## 2026-12-28 · Forms check first, then save; phone sign-in spinner

### Built
- **Create event checks the form in the browser before sending.** If something is wrong, there's no spinner and nothing is sent. The page scrolls to the first problem and puts the cursor there. The checks are the same ones the server uses (`parseCreateEventForm`).
- **Errors from the server are revealed the same way**, for example "the start time has passed": the page scrolls to the message.
- **One reusable hook** does the scrolling: `useRevealFirstError` in `src/lib/hooks`. It finds the first field marked invalid or the first alert message.
- **The Notify me email box** checks the address format before sending.
- **After entering the sign-in code,** the app does a full page load instead of a move inside the app. On phones the in-app move could hang, leaving the spinner running even though the sign-in had worked.

### New ideas
- **Check first, then show progress:** a spinner should only appear once the request is really going out.

### Challenges and fixes
- **The phone spinner.** The API log and database showed the code was accepted and a session was created, so the backend was fine. The client-side page change was what never finished.

### Decisions to review
- **No other forms were changed.** Login, welcome, profile name, profile notify email and join-by-code already check in the browser and keep their Save button disabled until the input is valid. Their errors also appear right next to the button.

### Your next steps
- On your phone: sign in, then try to create an event with a past time. The page should jump to the date field.

---

## 2026-12-21 · F5: the host console

### Built
- **Host buttons, all real:** Open queue, Start, Pause, Resume, Close (asks first), Next, No-show for the person being served, and Remove for anyone waiting. The API side is a new module, `apps/api/src/console`.
- **Four tiles on the host page:** Waiting (groups and people), Served, Avg per person, and No-shows.
- **The host page updates live** over its own stream (`GET /me/events/:id/live`). The old 15-second refresh is gone.
- **Tracker:** a "Paused" state that shows your place but no wait, and "Event closed" when the host closes the event while you're in line.
- **"Queue is open" emails** go to everyone who tapped Notify me:
  - People who signed in by phone are asked for an email once.
  - That address is saved as `users.notify_email` and can be changed on the profile page.
  - The worker sends 100 emails per Resend call and records who got one, so nobody is emailed twice.
- **Two new worker jobs:** `event-closed` (marks everyone still in line as `left`) and `notify-queue-open` (the emails).
- **Migration `0004_notify_email`** adds `users.notify_email` and `event_notify.notified_at`.

### New ideas
- **Conditional UPDATE:** `UPDATE events SET status = 'paused' WHERE status = 'live'`. If two taps race, only one changes a row and the other gets "not allowed". No locks are needed.
- **Idempotency key:** a label sent with a request, so that if the same request is sent again (a retry), the service does nothing new. Resend keeps it for 24 hours.
- **Throttled refresh:** a burst of joins redraws the host page at most once a second, not once per join.

### Challenges and fixes
- **A join landing at the moment of close.** The close script sets "closed" and empties the line in one step, so a join either gets in before it (and is ended with everyone else) or is refused. A join whose save job reaches Postgres after the close job is ended as `left` by the save job itself. The e2e test runs 20 joins at once during a close.
- **Two places changed one thing.** Start and Next lived in `events/`. They moved to `console/` with the other host actions, so `events/` only creates, edits and reads.

### Decisions to review
- The alert email isn't confirmed with a code. It only ever receives "the queue is open", but someone could type a stranger's address. If that becomes a problem, confirm it with a code.
- There's no automatic no-show. The host presses No-show.
- While paused: joins are allowed, waits are hidden, and Next and No-show are refused.

### Your next steps
1. Run `pnpm db:migrate` (adds the two columns).
2. Add to `.env.example`: `SQS_EVENT_CLOSED_URL`, `SQS_NOTIFY_QUEUE_OPEN_URL`, `WEB_URL` (and `SQS_BOOKING_STATUS_URL` from F4).
3. Restart `pnpm dev`. The worker now reads four queues.

---

## 2026-12-21 · "Uncached data" error when switching home tabs

### Built
- Upcoming (`/`) and Activity (`/activity`) each load their list inside their own Suspense boundary, with the list skeleton as the fallback.

### New ideas
- **Instant navigation check** (Next.js 16.3+, dev only): Next checks that clicking a link can show *something* of the new page right away. On a client navigation only the part below the shared layout re-renders, so a Suspense boundary in that layout (already showing) cannot show a fallback. Each page needs its own boundary around its data.
- A full page load was never affected, which is why `next build` passed and the error only showed in the dev terminal.

### Challenges and fixes
- The home layout deliberately had ONE boundary, so a tab switch kept the old tab until the new one was ready (no skeleton flash). Next now flags that as a blocking navigation. Changed to the recommended pattern: the tabs move at once, and a skeleton shows while the list loads. Switching Joined ↔ Hosted shows the skeleton too (the boundary is keyed by view).

### Your next steps
1. Reload the app, switch between Upcoming, Activity › Joined and Activity › Hosted, and check that the error no longer shows in the terminal or the dev overlay.

---

## 2026-12-21 · F4: live tracker, Start and Next

### Built
- **Start and Next for the host** (`POST /events/:id/start`, `POST /events/:id/next`). Start moves a queued event to live. Next finishes the party being served and calls the first in line ("Your turn"), in one Redis script.
- **Live tracker**: `GET /bookings/:id/live` streams the booking's place, wait (ETA) and "arrive by" time. The web tracker opens it with `useLiveBooking`, so the numbers move without a reload. It reconnects by itself after a dropped connection.
- **Real waits**: the wait counts the people ahead (whole groups) at a pace that starts from the host's "minutes per person" and learns from each Next. Event cards show a real "Est. wait" too.
- **`booking-status` job**: the worker saves `called` and `served` (with times) to Postgres, like joins.
- Upcoming bookings show the live status: someone just called shows "Your turn" before Postgres catches up.

### New ideas
- **Server-Sent Events (SSE)**: one long HTTP response the server keeps writing small messages to. The browser's `EventSource` reads it. It only goes server → browser, which is all a tracker needs, and is simpler than WebSockets.
- **Redis pub/sub**: `PUBLISH live:{eventId}` sends a message to every connection listening on that channel. Each API server listens once and updates its own trackers, so it scales to many servers.
- **A Nest guard** runs before the route's code and can refuse the request. Here it checks the booking is yours before the stream starts.
- **Interceptor**: code Nest wraps around every route (here, the monitoring package). It is why the guard was needed (see challenges).

### Challenges and fixes
- **A stranger's booking id got an empty 200 stream instead of a 404.** With an interceptor around the route, Nest sends the stream's 200 headers before an async handler finishes, so its "not found" came too late. Fix: the ownership check moved into a guard, which runs before interceptors and headers.
- **Does the Next `/api` proxy buffer streams?** Checked by hand: it does not. Messages arrived one by one through the web dev server.
- **Two servers, one tracker**: in the manual test, one API pressed Next and the other API (yours, on 4000) pushed the update. That proves the pub/sub path.
- Small: `liveState` reads only as much of the line as needed (up to one person, the host's first 100, or all of it for the trackers on a server).

### Decisions to review
- The pace learns from the time between two Nexts. A double tap on Next makes a tiny sample and speeds up the estimate (by 30%, then it recovers). If hosts double-tap often, we can ignore samples under a few seconds.
- Each API server re-reads the whole line once per change. That's fine for thousands; for 10K+ lines it can read less (noted in decisions.md).
- No polling fallback in the browser: `EventSource` works in every current browser, and the page shows "Reconnecting…" while it retries.

### Your next steps
1. Add to `.env.example`: `SQS_BOOKING_STATUS_URL=http://localhost:9324/000000000000/booking-status` (it already defaults to this in development).
2. If ElasticMQ was running before today, restart it so it has the new queues: `docker compose -f infra/docker-compose.yml restart sqs`. Then restart `pnpm dev` (the worker now reads two queues).
3. Try it: host an event with "open queue now", join from a second browser and open the tracker, then press Start and Next on the host page and watch the tracker move.
4. Commit when happy (the tree also holds the blockers, rejoin and F3 work).

---

## 2026-12-21 · Login form after logging out

### Built
- Log out now does a full page load to `/login` instead of a client-side navigation, so nothing of the previous person stays in memory.
- The login form resets its "sending" state when it is hidden, so going Back to it shows a working button.

### New ideas, in plain words
- **Kept-alive screens:** with `cacheComponents`, Next.js keeps screens you visited alive (hidden) with their state, so going back is instant. That also kept the old email and the spinning "Send code" button.

### Challenges and fixes
- **Not covered by a test:** this is browser navigation behavior; the web tests only cover logic. Checked by lint and typecheck; please try it by hand.

### Your next steps
1. Sign in, log out: the field should be empty and "Send code" should work.

---

## 2026-12-21 · Sign in from a phone on the same Wi-Fi

### Built
- In development the API now trusts this computer's own LAN addresses (e.g. `http://192.168.1.12:3000`) next to `WEB_ORIGINS`, so a phone can sign in without editing `.env` (`apps/api/src/config/trusted-origins.ts`). Production and tests still use `WEB_ORIGINS` exactly.
- Tests: 3 unit tests. By hand: verify from `http://192.168.1.12:3000` signs in; from another origin it is refused with 403.

### New ideas, in plain words
- **Origin check:** the browser says which site a request comes from (`Origin`). The API only lets listed sites sign in or change things with your cookie, so another website cannot act as you.

### Challenges and fixes
- **The phone was refused** ("Cross-origin sign-in refused"): its page came from 192.168.1.12, which was not on the list.
- **Noticed, not changed:** a sign-in from a refused origin still uses up the code; the visitor must ask for a new one.

### Your next steps
1. Restart `pnpm dev` (the API reads the list at startup), then sign in on the phone again.

---

## 2026-12-21 · F3: event page by code, joining a queue, saving bookings, Notify me

### Built
- **Your decisions:** AWS (SQS + Lambda); include basic booking reads; ElasticMQ locally; only `@aws-sdk/client-sqs` added.
- **Infra:** ElasticMQ (local SQS) in `infra/docker-compose.yml`, queues `persist-booking` and its dead-letter queue `persist-booking-dlq` in `infra/elasticmq.conf`.
- **Contracts:** `PersistBookingJob` (`jobs.ts`), booking error codes, `NotifyResponse`, `NOTIFY_NOT_ALLOWED`.
- **Domain:** `uuidv7()`.
- **API** (new folders `queue/`, `jobs/`, `bookings/`, `visitor/`):
  - `GET /events/by-code/:code`: the event page, cached in Redis for 5 minutes, with rate limits (wrong codes have their own).
  - `POST /events/by-code/:code/bookings`: rate limits, the Lua join script, then the SQS job.
  - `GET /bookings/:id` (works before the row is saved, from Redis) and `GET /me/bookings?tab=`.
  - `PUT` / `DELETE /events/:id/notify`, `GET /me/notify`.
  - Host pages now show the real people waiting (`inQueue`, first 100 of the queue with names).
- **Worker:** the sample HTTP app is replaced by a standalone NestJS app: `handlers/persist-booking.ts`, `main.ts` (reads ElasticMQ locally), `lambda.ts` (for AWS). `pnpm dev` now starts it too.
- **Web:** the event page, Join, Notify me, the tracker and My bookings use the real API. Someone already in the queue who taps Join goes to their tracker.
- **Tests:** domain 69, API unit 29, API e2e 56 (11 new: event page, join refusals, rate limits, 50 people joining at once, one person tapping 8 times at once, reads, Notify me), worker 1 + 6 e2e (repeat delivery, partial failure, empty batch, rejoin retry, reading a real queue), web 156. By hand: signed in with two test phones on a spare port, created an event, joined; the worker saved the row within 2 seconds. Test data deleted.

### New ideas, in plain words
- **SQS message lifecycle:** the worker receives a message, which hides it for 30 seconds (visibility timeout). If the worker deletes it, it is done; if not, it comes back to be tried again. After 5 tries it moves to the dead-letter queue, a holding pen for a person to inspect.
- **Partial batch failure:** a batch of 10 messages where 1 fails: only that 1 comes back, the 9 good ones are deleted.
- **Long polling:** the worker asks "anything for me?" and SQS waits up to 20 seconds before saying no, so an empty queue costs almost nothing.
- **Lua script:** Redis runs the whole join as one step, so two taps at the same moment cannot both get in. The test with 8 simultaneous taps proves it.
- **Hash tag:** the `{...}` part of a Redis key decides which server holds it in a cluster; all keys of one event share it.

### Challenges and fixes
- **Your `.env` has a Resend key**, so my by-hand test first tried to email codes to `example.com` addresses (Resend refused; nothing was sent). I used test phone numbers instead, whose codes only print in the API log.
- **Sign-in tests empty Redis database 15** while other test files run, so the queue tests use their own database (14).
- **The worker folder lost `test/`** when I removed the sample test; recreated it.

### Known gaps (later slices)
- Leaving a real booking (F6) still goes to the mock, so "Leave" on a real booking fails until F6.
- No ETA (F4) and no live updates (F4): the tracker shows the position when the page loads.
- If an SQS send fails, the row is missing until the reconcile job exists (hardening). It is logged as an error.
- Search and discovery (F7) still use mock events.

### Your next steps
1. `docker compose -f infra/docker-compose.yml up -d` (adds the local SQS), then `pnpm dev`.
2. Try it: create an event with "open queue now", then sign in as someone else (another browser), enter the code, join. Watch the worker log "persist-booking" quietly save it; the host page shows the person.
3. Optional, for production docs: add to `.env.example`:
   `SQS_PERSIST_BOOKING_URL=http://localhost:9324/000000000000/persist-booking` and `AWS_REGION=ap-south-1` (both have these defaults in development).
4. Review and commit.

---

## 2026-12-21 · Rejoin an event after leaving

### Built
- **Your decision:** a person can join the same event again after leaving (or being served). It is a new booking at the back of the line.
- **Database** (`packages/db`): the rule "one booking per person per event, ever" (`bookings_event_user_unique`) is replaced by "one ACTIVE booking per person per event" (`bookings_event_user_active_uniq`, only for `waiting` and `called`). Migration `0003_bookings_rejoin.sql`: creates the new index first, then drops the old constraint, so there is no moment without a rule.
- **Design:** `ub:{eventId}` now holds only active bookings; every script that ends a booking removes the person from it. The worker will insert with `ON CONFLICT (id) DO NOTHING` (the API-made booking id), not `(event_id, user_id)`.
- **Docs:** architecture, backend map, decisions, queue-engine and db-migration skills, join rate-limit comment.
- **Tests:** new API e2e `bookings-schema.e2e-spec.ts` (two active bookings refused, rejoin after leaving allowed); new web test (leave, then join again). Web 153, API unit 28 pass. API e2e: 44 pass, the new one fails until the migration is applied.

### New ideas, in plain words
- **Partial unique index:** a uniqueness rule that only looks at some rows. Here Postgres checks "one per person per event" only among bookings that are still waiting or called; finished ones are ignored.
- **Idempotent insert:** running the same job twice gives the same result. The booking id comes with the job, so a repeat insert of the same id does nothing.

### Challenges and fixes
- **Migrations are blocked for me** (your auto-mode rules deny `pnpm db:migrate`), so the new e2e test fails on your dev database until you run it.
- **Order of jobs:** a rejoin could reach the worker before the old booking's "left" update. The new index would refuse it; the worker should fail that item so SQS retries it a moment later (written into the architecture for F3).

### Your next steps
1. Run `pnpm db:migrate` (dev database only), then `pnpm --filter api test:e2e`: all 45 should pass.
2. Decide AWS SQS + Lambda or Cloudflare Queues + Workers.
3. Review and commit.

---

## 2026-12-20 · Queue design blockers settled, serving rules, rate limits

### Built
- **Your decisions:** one booking per person per event, no cap across events ("max 3 active" is gone); join by code (`POST /events/by-code/:code/bookings`); the rest as suggested.
- **Design** (`docs/architecture.md`, `docs/backend-map.html`, `docs/decisions.md`, README, queue-engine and auth-otp skills):
  - Join: the Lua script runs first; the persist job is sent only if it succeeds, carrying `seq`.
  - The API makes the booking id (UUID v7), so `GET /bookings/:id` works before the worker writes the row.
  - New Redis keys: `bk:{eventId}` (bookingId → userId), `ub:{eventId}` (userId → bookingId, the "already booked here" check), `called:{eventId}` (who is called now). `active:{userId}` and `event:id:{id}` are not needed.
  - Serving: one **Next** button (called person → served, next in line → called), **No-show**, **Remove** for someone waiting. No skip. Paused still accepts joins. Close ends everyone in line as `left`.
- **Domain** (`packages/domain`):
  - `event-lifecycle.ts`: pause, resume and close; `acceptsJoins` now includes paused; new `acceptsServing` (live only).
  - `booking-lifecycle.ts` (new): booking statuses and what call, serve, no-show, leave and close do to them.
  - `rate-limits.ts` (new): every limit in one file. OTP limits moved here unchanged; new code-lookup and join limits.
- **Contracts:** `BookingStatusSchema` now uses the domain's list, and the join comment names the new route.
- **Web mock:** the "3 queues at once" refusal is gone.
- **Tests:** domain 66 (new: pause/resume/close, booking transitions, rate-limit sanity), web 152, API unit 28, API e2e 44. All pass.

### New ideas, in plain words
- **Fixed-window rate limit per account vs per IP:** many people share one IP (venue Wi-Fi, mobile carriers), so the per-IP limits are about 10x wider and the per-account limits do the real work.
- **Reverse lookup hash:** Redis has no "find by value", so to go both ways (bookingId ↔ userId) we keep two small hashes.
- **UUID v7:** a unique id that starts with the time, so new ids sort after old ones and Postgres indexes stay tidy.

### Challenges and fixes
- **Docker had stopped** (both containers exited, probably a restart or sleep), so the e2e tests could not connect. Started them again with `docker compose -f infra/docker-compose.yml up -d`; data was still there.
- **One booking per event, ever:** Postgres allows one `bookings` row per person per event. If someone left and joined again, the worker's insert would be dropped silently. So leaving and rejoining the same event is refused (`ub:{eventId}` keeps the entry).

### Decisions to review
- Rejoining an event you left is refused. Allowing it needs a schema change (unique only for active bookings).
- Rate-limit numbers: lookups 60/min per account, 600/min per IP, 20 wrong codes per 10 min per account; joins 10/hour per account, 300/min per IP.

### Your next steps
1. Read the new rate-limit numbers in `packages/domain/src/rate-limits.ts`; change any you disagree with.
2. Decide AWS SQS + Lambda or Cloudflare Queues + Workers for the worker; F3 (real booking) comes after.
3. The UI reference still has a "Booking limit reached" modal; it is no longer used.
4. Review and commit.

---

## 2026-12-19 · F2: create events, My events, code + QR

### Built
- **Your decisions:** strict F2 (Open queue / Start stay mocked until F5); QR with the `qrcode` package, drawn on the server.
- **API** (`apps/api/src/events`, new module):
  - `POST /events`: draft, saved for later, or queue open now. A 6-character code from `generateEventCode`, fed by the operating system's secure randomness; if the code is taken, it draws again (up to 5 times).
  - `PUT /events/:id`: edit or publish a draft. The "is it still a draft?" check is inside the UPDATE itself.
  - `GET /me/events` (soonest first) and `GET /me/events/:id`.
  - Errors: 400 `STARTS_IN_PAST`, 404 `EVENT_NOT_FOUND` (also for someone else's event), 409 `NOT_A_DRAFT`.
  - No Redis yet: "people in queue" is 0 and the queue list is empty until F3.
- **Contracts:** `EventErrorCodeSchema`. No database change (the `events` table was already there).
- **Web:** `getMyEvents`, `getHostedEvent`, `createEvent`, `updateDraft` call the real API (`serverSend` forwards your session cookie from server actions). The "Event created" screen shows a scannable QR of the event link. The old mock create/edit code was removed.
- **Tests:** API unit 28 (new: row → contract), API end-to-end 44 (12 new event tests, including the code-clash retry), web 152 (new: QR). Manually: created an event through the real form in a browser, then the hosted list, created page with QR, edit page, host page and profile against the real API.

### New ideas, in plain words
- **UNIQUE constraint as the referee:** instead of checking "is this code free?" and then inserting (two requests could both see "free"), we just insert. Postgres refuses a duplicate with error `23505`, and we try another code.
- **Conditional UPDATE:** `UPDATE … WHERE id = … AND host_id = … AND status = 'draft'` changes nothing if the event was published a moment ago, so no request can edit a published event.
- **404 instead of 403:** answering "not found" for other people's events means nobody can find out which event ids exist.
- **Server actions (Next.js):** the create form posts to a function that runs on the web server; it calls the API with your cookie, so the API knows who is creating the event.

### Challenges and fixes
- **Tests could not share Redis:** the sign-in tests empty the test Redis while other test files run at the same time. The event tests now sign users in by creating a session directly (`test/support/test-users.ts`), without the code flow.
- **The API and web were not running** when I checked by hand, so I used temporary copies on ports 4021 and 3021 and stopped them afterwards; test data was deleted.

### Your next steps
1. `pnpm dev`, open http://localhost:3000/activity?view=hosted → Create event. Publish one, see the code and QR; save a draft and edit it.
2. Note: the visitor side (entering the code, joining) and Open queue / Start are still mocked; real events become joinable in F3.
3. Review and commit.

---

## 2026-12-19 · Profile page (`/me`) and log out

### Built
- **Web `/me`** (design reference "Profile"): initials avatar, your name with Edit (uses `PUT /me`), a Verified chip, three tiles (Bookings, Attended, No-shows), links to Joined queues and Your events, and a **Log out** button. Loading skeleton included. The avatar and the bottom nav already pointed here; the page was missing.
- **Log out:** the button calls `POST /api/auth/logout` (built in F1). The API deletes the session row in Postgres and clears the `sid` cookie; the page then goes to `/login` with `replace`, so Back does not return to a signed-in screen.
- **Stats rule:** `features/profile/stats.ts`: Attended = served, No-shows = marked absent by the host; leaving a queue yourself is not a no-show. The bookings are still mock data until F3.
- **Tests:** 2 new web tests (stats). Web 145 passed. API end-to-end 32 passed now that migration `0002` is applied.

### New ideas, in plain words
- **Logging out with server sessions:** the cookie only holds a random id. Deleting the session row is what ends the session; even a copied cookie stops working at once.
- **`router.refresh()` (Next.js):** after logging out or renaming, it re-asks the server for the page, so nothing stale from the signed-in view stays on screen.

### Challenges and fixes
- **Postgres had stopped** during your first `pnpm db:migrate` (a clean shutdown), so the migration could not connect. Nothing was half-applied; after `docker compose up -d` it applied fine.
- **End-to-end tests hit the per-IP limit:** every test request comes from 127.0.0.1, and the new email tests pushed the suite past 20 codes an hour. The test file now resets the per-IP counters before each test; the per-contact limit keeps its own test.
- **Resend is live in your `.env`:** my manual check with a made-up `@example.com` address got Resend's 422 ("use our testing email address"), shown to the person as `SEND_FAILED`. Correct behaviour; I checked the page with a phone number instead.

- **Signed-out pages had no styles (bug since F1):** the route guard (`proxy.ts`) also redirected Next's own CSS and JavaScript files to `/login`, because its `matcher` pattern excluded nothing. With a cookie everything passed, so it only showed after you deleted `sid`. Fix: the proxy now lets `/_next/...` and any file with an extension through in code (5 new tests, written failing first), and the matcher is the plain one from the Next.js docs. Checked signed out at 1440 and 360 px.

### Your next steps
1. Open http://localhost:3000/me, try Edit and Log out.
2. Review and commit (F1b email sign-in plus this page).

---

## 2026-12-19 · F1b: sign in with phone or email

### Built
- **Your decisions:** one field, "Mobile number or email" (an @ means email); a phone and an email are separate accounts; emails go through **Resend** (first built with a Cloudflare worker, switched before anything shipped).
- **Shared rules** (`packages/domain/src/contact.ts`): `parseContact` turns what was typed into `{ channel: "phone", address: "+91…" }` or `{ channel: "email", address: "lower-case" }`, or `null`. `redactContact` for logs. The send limit is now per contact (`OTP_SEND_LIMITS.perContact`).
- **Contracts:** send and verify take `{ contact }` instead of `{ phone }`; the send answer says which `channel` was used; `SMS_FAILED` became `SEND_FAILED`; `Me.phoneVerified` became `Me.verified`.
- **Database:** migration `0002_users_email.sql`: `users.phone` may be empty, new `users.email` (UNIQUE), and two checks: every user has a phone or an email, and emails are stored lower-case.
- **API:**
  - `OtpService` keys codes by contact: `otp:phone:+91…` or `otp:email:a@b.com`. The code's hash also includes the channel, so a phone code never works for an email.
  - New `EmailSender`: `ResendEmailSender` calls `POST https://api.resend.com/emails` with `Authorization: Bearer <RESEND_API_KEY>` (plain `fetch`, no new library, 8 s timeout); `ConsoleEmailSender` prints the code in development when `RESEND_API_KEY` is not set.
  - The email's wording (subject, text, HTML) is in `apps/api/src/auth/otp-email.ts`.
  - New settings `RESEND_API_KEY` and `EMAIL_FROM` (default `eQueue <onboarding@resend.dev>`), checked at startup. Production refuses to start without a key, or with the `resend.dev` test sender.
- **Web:** the login screen has one field and shows `+91` only once the text looks like a phone; the button reads "Email me a code" for emails. The verify screen shows the full email (to spot typos), says to check spam, and offers "Change email".
- **Tests:** domain 56 (new `contact.test.ts`), API unit 24 (Resend sender, email text, env), web 143 (new `contact.test.ts`). API end-to-end: 6 new auth tests (email send, email sign-in in any letter case, separate accounts, phone code refused for an email, `SEND_FAILED` then retry).

### New ideas, in plain words
- **Abstract class as a "slot":** `EmailSender` says *what* (send this code to this address), not *how*. `AuthModule` decides which version fills the slot, the same way `SmsProvider` works. Tests put a fake in the slot.
- **Factory provider (NestJS):** `useFactory` lets the module choose the class at startup from the settings: Resend when `RESEND_API_KEY` is set, console otherwise.
- **CHECK constraint (Postgres):** a rule the database itself enforces on every row. Even a bug in the API cannot store a user with neither phone nor email, or an email in capitals.
- **NULL and UNIQUE (Postgres):** a UNIQUE column can hold many empty (NULL) values, so lots of phone-only users can all have no email.
- **API key (Bearer token):** a secret string Resend gave you; every request carries it in the `Authorization` header so Resend knows it is your account. It lives only in `.env`.
- **Verified domain:** Resend sends "from" your domain only after you add DNS records (SPF, DKIM) proving you own it. Until then it only lets you email yourself from `onboarding@resend.dev`.

### Challenges and fixes
- **`users.phone` was the identity.** Email accounts need it to be optional. Fixed with a new migration (`0002`), never by editing `0000`, plus the "phone or email" check, so the database still guarantees every user can sign in.
- **Same person typing their email in capitals** would have created a second account. `parseContact` lower-cases, and a database check refuses anything that is not lower-case.
- **Switched from Cloudflare to Resend** (your call): Cloudflare's Email Sending is in beta and needs Workers Paid to reach any address, plus a worker to deploy and a shared secret. Resend is one HTTP call with a free plan (100 emails a day, 3,000 a month). The worker folder was deleted; contracts, database, web and the phone flow did not change.
- **Testing sender limit:** without a verified domain, Resend's `onboarding@resend.dev` only delivers to your own Resend account's email. Production refuses that sender, so it cannot ship by accident.
- **Docker was not running** when the end-to-end tests started (every test failed to connect). I started Postgres and Redis again with `docker compose up -d`; your data was still there.
- **Blocker: migration `0002` is not applied** (only you run migrations). Until it is, every API call that reads `users` fails with `column "email" does not exist`, including the phone login. 16 end-to-end tests fail for that one reason; everything else passes.

### Decisions to review
- `Me` exposes `verified`, not the phone or email (same privacy rule as before).
- Email codes use the same numbers as SMS codes (5 minutes, 5 tries, 30 s resend, 5 sends per hour per address).
- The email text and design are in `apps/api/src/auth/otp-email.ts`: change the wording there.

### Your next steps
1. Read `packages/db/drizzle/0002_users_email.sql` (5 lines), then run `pnpm db:migrate`. Tell me and I will run the end-to-end tests again.
2. Add to `.env.example` (placeholders):
   ```
   RESEND_API_KEY=
   EMAIL_FROM=eQueue <onboarding@resend.dev>
   ```
3. Create a key at https://resend.com (API Keys), put `RESEND_API_KEY=re_…` in `.env`, restart the API and sign in with **your Resend account's email**. Without a key, email codes print in the API terminal.
4. Before real users: verify your domain in Resend (Domains) and set `EMAIL_FROM=eQueue <no-reply@yourdomain.com>`. Steps are in README "Email codes with Resend".
5. Review and commit.

---

## 2026-12-19 · F1: phone OTP sign-in

### Built
- **Your decisions:**
  - Sessions live in a cookie backed by Postgres (`@nestjs/authentication`, approved).
  - New users type their name after the first code.
  - Backend and web shipped in one change.
- **Shared rules** (`packages/domain`):
  - Phone rules: `cleanPhone`, `isValidPhone`, `toE164`, `redactPhone`.
  - OTP numbers: 6 digits, 5 minutes, 5 tries, resend after 30 s.
  - Send limits: 5 per phone per hour, 20 per IP per hour. Verify: 50 per IP per hour.
- **Contracts:** `auth.ts` (send and verify), `errors.ts` (one error shape with a stable `code`), `users.ts` (`Me.name` can be null, plus `PUT /me`).
- **Database:** migration `0001_sessions.sql` adds the `sessions` table.
- **API:**
  - `POST /auth/otp/send`, `POST /auth/otp/verify`, `POST /auth/logout`, `GET /me`, `PUT /me`.
  - Every route needs a session unless it is marked `@Public()`.
  - Shared `RateLimitService` (reused in F3), one error filter, a validation pipe.
  - `SmsProvider` interface; the dev version prints the code in the API terminal.
- **Web:**
  - Login and verify screens call the real API.
  - New `/welcome` name step.
  - Route guard in `src/proxy.ts`: signed-out visitors go to `/login?next=…`.
  - `getMe()` is real now; every other screen still uses mock data.
  - Browser calls go through the web app's own `/api/*`.
- **Tests:**
  - 18 domain tests and 13 API unit tests.
  - 25 API end-to-end tests: 15 auth, 3 health, 7 session-store contract.
  - 137 web tests.
  - A full manual sign-in: code → cookie → name → home page → logout.

### New ideas, in plain words
- **OTP (one-time password):** a short code sent by SMS. Proving you can read it proves you own the phone.
- **Hash / HMAC:** a one-way scramble. We store the scrambled code, not the code, so a copy of Redis is useless to an attacker. HMAC mixes in a secret (`AUTH_SECRET`) so nobody can scramble guesses to compare.
- **Session cookie:** after a correct code the API saves a session row and gives the browser a random token in a cookie. The browser sends it with every request; the API looks it up to know who you are. Logout deletes the row, so the token stops working at once.
- **httpOnly cookie:** JavaScript on the page cannot read it, so a script injected into the page cannot steal it.
- **Global guard:** a NestJS check that runs before every route. Ours answers 401 unless there is a valid session. `@Public()` opts a route out.
- **Pipe:** NestJS code that checks or transforms input before the controller sees it. Ours checks bodies against the zod contracts.
- **Exception filter:** NestJS code that turns any error into the HTTP answer. Ours always answers `{ statusCode, code, message }`.
- **Rate limit (fixed window):** a counter in Redis per action and caller, which resets after the window, e.g. 5 codes per phone per hour.
- **Lua script in Redis:** a few commands that run as one step, so two requests at the same moment cannot both "win".
- **CSRF:** a trick where another website makes your browser send a request with your cookie. The auth package refuses sign-ins and writes that come from other origins.
- **X-Forwarded-For:** a header where proxies write the original caller's IP.

### Challenges and fixes
1. **The session-store contract tests failed: "invalid input syntax for type uuid".**
   - **Cause:** the package's test suite invents user ids like `user-1`. Our `sessions.user_id` must be a real UUID that points at a user. That rule is intended: no session can point at nobody.
   - **Fix:** the test maps each invented id to a real test user and deletes them afterwards. The real store code is still what is tested.
2. **`/ready` lost its body after the error filter arrived.**
   - **Cause:** it threw an exception to answer 503, and the new filter replaced the `{ status, postgres, redis }` body with the generic error shape.
   - **Fix:** a not-ready answer is not an error. The controller now sets status 503 and returns the body. Caught by the existing e2e test.
3. **Every browser counted as the same IP.** The tests could not catch this: they call the API directly. A real request through the web app showed it.
   - **Cause:** browser calls go through the Next `/api` rewrite, which does not pass the caller's IP on. The API saw everyone as `127.0.0.1`: one shared limit of 20 codes per hour for the whole site.
   - **Fix:** `proxy.ts` now forwards the caller's IP.
4. **A client could fake its IP.**
   - **Cause:** the rewrite also passes on any `X-Forwarded-For` the client makes up, and the API trusted every private address.
   - **Fix:** the API trusts exactly one proxy hop (`trust proxy = 1`), and `proxy.ts` keeps only the last entry.
   - **Still open:** in local dev a client can still fake it, because Next does not add its own entry when one is present. **In production a load balancer or hosting platform must set `X-Forwarded-For`** (standard on AWS ALB, Vercel, Cloudflare). Per-phone limits work either way.
5. **A constructor parameter Nest could not inject.**
   - **Cause:** I gave `OtpService` a clock parameter for tests; Nest would have tried to inject it and failed at startup.
   - **Fix:** removed it before it ran; tests fake time with Vitest instead.
6. **The web typecheck failed after adding `/welcome`.**
   - **Cause:** Next.js generates route types into `.next/`, and they were stale.
   - **Fix:** `pnpm exec next typegen`. Running `pnpm dev` does this too.
7. **Blocked for me:** editing `.env` and running migrations. You renamed the secret and applied `0001`.

### Decisions to review
- **Session lifetime:** 30 days at most, ended after 14 days without a visit. Every sign-in costs an SMS, so sessions last long.
- **Rate limits:** 5 codes per phone per hour, 20 per IP per hour, 50 verify attempts per IP per hour. These are guesses: tune with real traffic. All live in `packages/domain/src/otp.ts`.
- **`AUTH_SECRET` replaces `JWT_SECRET`:** there is no JWT anymore. The secret now keys the OTP hashes.
- **Cookies locally:** the cookie is called `sid` and is not `Secure`, so phones on your Wi-Fi (http://192.168…) can sign in. In production it is `__Host-sid` and Secure. Add the phone's address to `WEB_ORIGINS` to test on it.
- **Tests on your dev database:** e2e tests use Redis database 15, which they wipe first, and your dev Postgres, deleting the users they create. A separate test database can come later.

### Your next steps
1. Try it: `pnpm dev`, open http://localhost:3000. You are sent to `/login`. Enter any valid number (e.g. 98765 43210) and read the code in the **API terminal**. After it you get the name step, then home.
2. Real SMS: choose a provider and start Indian **DLT registration** (sender ID and message template) early; it takes days. Then I add one `SmsProvider` class.
3. Put `AUTH_SECRET`, `WEB_ORIGINS` and `API_URL` (placeholders only) in `.env.example`.
4. Review and commit F1. Next slice: F2 (create event, My events).

---

## 2026-12-19 · F0: backend skeleton

### Built
- **Local services:** Postgres and Redis run in Docker (`infra/docker-compose.yml`).
- **Database schema** (`packages/db/src/schema/`): the 4 tables from `docs/architecture.md` (users, events, bookings, event_notify) with their keys, indexes and checks. First migration generated: `packages/db/drizzle/0000_init.sql`. **Not applied yet.**
- **Database client** (`packages/db/src/client.ts`): `createDb(url)` opens a connection pool and gives back `db`, `ping()` and `close()`.
- **API skeleton** (`apps/api/src/`):
  - `config/`: checks every environment variable at startup.
  - `database/`: one shared Postgres pool.
  - `redis/`: one shared Redis connection.
  - `health/`: `GET /health` and `GET /ready`.
  - OpenAPI docs at `/docs`.
  - Logs are JSON lines in production.
  - Connections close cleanly on shutdown.
- **Contract:** `packages/contracts/src/health.ts`.
- **Scripts:** `pnpm --filter api dev` (watch mode) and `pnpm --filter api typecheck`. `pnpm dev` now builds the shared packages first.
- **Tests:** 11 unit tests and 3 end-to-end (e2e) tests, all passing. The e2e tests boot the real app against Docker Postgres and Redis.
- Removed the "Hello World" scaffold.

### New ideas, in plain words
- **NestJS module:** a folder-sized unit that bundles related code: controllers answer HTTP, services hold the logic, providers are anything that can be injected. `AppModule` imports all the others.
- **Dependency injection:** a class asks for what it needs in its constructor (`@Inject(RedisService)`) and Nest hands it the single shared instance. Tests can hand it a fake instead, which is how the "Postgres is down" test works.
- **Global module:** `DatabaseModule` and `RedisModule` are marked `@Global()`, so every feature module can inject them without importing them.
- **Connection pool:** opening a Postgres connection is slow, so the pool keeps up to 10 open and lends them out per query.
- **Migration:** a SQL file that moves the database from one shape to the next. Drizzle writes it from our TypeScript schema (`pnpm db:generate`), and `pnpm db:migrate` runs it. Once applied, never edit it: write a new one.
- **Enum type:** a Postgres column that only accepts listed values (`event_status`: draft, scheduled, …).
- **Index:** a lookup structure that makes "find rows where X" fast. Without one, Postgres reads the whole table.
- **Liveness vs readiness:** `/health` means "the process is alive, don't restart me". `/ready` means "I can serve, send me traffic". Keeping them apart stops a database outage from causing restart loops.
- **PING / PONG:** the cheapest Redis command; it proves the connection works.

### Challenges and fixes
1. **The API answered 500 with "Cannot read properties of undefined (reading 'parse')".**
   - **Cause:** apps use the *built* copy of a shared package (`packages/contracts/dist`). I changed the contract source but did not rebuild it, so the new schema did not exist yet.
   - **Fix:** `pnpm --filter @equeue/contracts build`. `turbo.json` now builds packages before `pnpm dev`.
   - **Remember:** after changing anything in `packages/*`, rebuild it (or restart `pnpm dev`).
2. **drizzle-kit crashed with `ENOENT … drizzle/meta/_journal.json`.**
   - **Cause:** I regenerated the unapplied migration by deleting its files, but left an empty `meta/` folder. drizzle-kit takes the folder as "migrations exist" and looks for the journal.
   - **Fix:** remove the empty folder. Only ever regenerate a migration that is neither applied nor committed.
3. **The scaffold sent telemetry with fake keys.**
   - **Cause:** the Nest template configured NestJS Observe with the placeholder `YOUR_APP_KEY`, so it would try to send data to the vendor and be refused.
   - **Fix:** Observe is now on only when `NODE_ENV=production`, with real keys from the environment.
   - **Still pending:** `apps/worker` has the same placeholder. Fix it when the worker is built (F3).
4. **A missing index found while reading the generated SQL.**
   - **Cause:** when a host opens a queue, the worker reads `event_notify` by event, but that table's primary key starts with `user_id`, so the lookup would scan the whole table.
   - **Fix:** added `event_notify_event_id_idx`. This is why we always read the SQL before applying it.
5. **Not allowed for Claude: reading `.env` files or running `pnpm db:migrate`.** These are your project rules. I ran the tests with the URLs passed in the shell instead, and left the migration and `.env.example` to you.

### Decisions to review (schema choices the architecture left open)
- `users.name` may be empty: the first OTP sign-in only knows the phone. F1 decides when to ask for a name.
- `users.role` is an enum `customer | host`, defaulting to `customer` (from apps/api/CLAUDE.md).
- Added `created_at` to users and events (not in the architecture doc; useful for sorting and support).
- `events.details` (jsonb) holds `description`.
- Checks in the database:
  - `lat` and `lng` are both set or both empty.
  - `max_party_size` is above 0.
  - `min_per_person` is empty or above 0.
  - `party_size` is above 0.
- Foreign keys use `ON DELETE no action`: you cannot delete a user or event that still has bookings.
- The trigram index for search (needs the `pg_trgm` extension) waits for F7.
- The gaps in docs/backend-map.html (`seq` in the persist job, the `active:{userId}` key, …) are not touched by F0; they come up in F3 and F5.

### Your next steps
1. Make sure `.env.example` (and your `.env`) has these lines. Claude cannot read or edit those files:
   ```
   DATABASE_URL=postgres://equeue:equeue@localhost:5432/equeue
   DATABASE_URL_DIRECT=postgres://equeue:equeue@localhost:5432/equeue
   REDIS_URL=redis://localhost:6379
   JWT_SECRET=change-me
   # optional: PORT=4000, NODE_ENV=development
   ```
2. Read `packages/db/drizzle/0000_init.sql`, then apply it to your local database: `pnpm db:migrate`.
3. Run `pnpm --filter api dev` and open http://localhost:4000/ready and http://localhost:4000/docs.
4. Optional: link NestJS Observe (hosted tracing) with `npx @nestjs/observe link`. It only runs in production.
5. Review and commit F0. Next slice: F1 (OTP login), which needs your approval for a JWT library and a cookie parser.
