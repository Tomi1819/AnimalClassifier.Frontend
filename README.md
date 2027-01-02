# AnimalClassifier.Frontend 🐾

**AnimalClassifier.Frontend** is the web-based user interface for the [*AnimalClassifier*](https://github.com/Tomi1819/AnimalClassifier) project. It allows users to upload animal images and receive classification results via a machine learning backend service.

## 🔍 Overview

A lightweight, framework-free interface built with HTML, CSS, and vanilla JavaScript, bundled by [Vite](https://vite.dev/).

## 🛠️ Technologies Used

- 🌐 HTML
- 🎨 CSS
- ⚙️ JavaScript (Vanilla, ES modules)
- ⚡ Vite (dev server, API proxy, production build)
- 🧪 Vitest and ESLint (tests and lint)
- 🔣 [Font Awesome Free](https://fontawesome.com/license/free) 5 (the home page's icons, CC BY 4.0)

## 🚀 Getting Started

Start the backend first, using the `https` launch profile (`https://localhost:7292`):

```bash
cd ../AnimalClassifier/AnimalClassifier
dotnet run --launch-profile https
```

Then start the frontend:

```bash
npm install
npm run dev
```

The app is served at <http://localhost:3000>.

| Script            | Description                                   |
| ----------------- | --------------------------------------------- |
| `npm run dev`     | Dev server with hot reload and the API proxy   |
| `npm run build`   | Production build into `dist/`                  |
| `npm run preview` | Serves the production build locally            |
| `npm run lint`    | Checks every module with ESLint                |
| `npm test`        | Runs the tests once with Vitest                |

A test sits beside the module it tests, as `name.test.js`. Tests run in Node;
one that needs a document starts with `// @vitest-environment jsdom`.

GitHub Actions runs `npm ci`, `npm run lint`, `npm test` and `npm run build`
on every pull request, and on main after each merge
(`.github/workflows/ci.yml`), on the Node version `.nvmrc` names.

## 🔌 Backend Connection

In development, Vite proxies `/api` to the backend (see `vite.config.js`). Requests therefore stay same-origin, so **CORS does not apply and the self-signed development certificate is accepted automatically**.

If the backend runs on a different port, change `BACKEND_URL` in `vite.config.js`.

For deployments where the frontend is served from a different origin than the API, set `VITE_API_BASE_URL` in `.env.production` to the backend origin, and add that frontend origin to `Cors:AllowedOrigins` in the backend's `appsettings.json`. Leave it empty when the backend serves the built frontend itself.

> Only `VITE_`-prefixed variables are exposed to the browser, and they are baked into the bundle at build time. Never put secrets in them.

## 🗝️ Passkeys

The login page offers a passkey alongside the password, and the account page
registers and removes them. Both are hidden where the browser cannot take part,
which is decided by `isPasskeySupported` in `src/auth/passkeys.js`: it looks for
the JSON helpers on `PublicKeyCredential`, which spare the module from
converting every field to and from its binary form by hand.

Adding a passkey asks for the account's password as well as a name. A passkey
outlasts the session that adds it, so the backend confirms the password before
it hands `registerPasskey` the options, and a wrong one is explained under the
form.

A passkey is bound to the domain in the address bar, so the backend's relying
party id has to be this frontend's domain. In development that is `localhost`,
which browsers accept without HTTPS; a deployment needs HTTPS and a domain
shared with the API. See the backend README.

## ⚙️ Account settings

The account page is a list of settings, grouped under titles such as "Sign-in
and security". Each row names a setting, sums up its state, and opens in place
to change it; opening one closes any other, so the page never holds two
changes half made.

To add a setting:

1. Add a row to a group's list in `pages/account.html`: an `li.setting` with an
   id, a `.setting__head` holding the label, the summary and a button marked
   `data-setting-open`, and a `.setting__panel hidden` holding the change, with
   a button marked `data-setting-close`. A setting that is a single action,
   such as signing out everywhere, can leave the panel out and give its button
   a handler of its own.
2. Give it a module in `src/account/` that calls `initSetting` from
   `src/account/setting.js`. `onOpen` focuses where the user starts, `onClose`
   clears whatever was typed, and the returned `close` puts the panel away once
   the change is made.
3. Call that module's init from `src/pages/account.js`.

A setting that belongs with none of the groups gets a new
`section.settings-group` of its own, as deleting the account has in "Danger
zone".

## ✏️ Changing the name

The token carries only the email, so the "Profile" group asks the backend for
the name with `getProfile` in `src/auth/account.js` and shows it as the row's
summary. The field starts from that name, and cancelling puts it back.

`changeName` saves what was typed. The backend keeps the letters as they are
and tidies only the spacing, and the row shows its copy. Passkeys made before
the change keep the old name on the user's devices.

## ✉️ Confirming the email

The backend emails each new account a link to `pages/confirm-email.html`,
carrying the address and a token. The page confirms the email once its button
is pressed rather than as it opens, since mail scanners open the links in a
message too. `readEmailedLink` in `src/auth/emailed-link.js`, which the password
reset page shares, takes the two out of the address bar as it reads them, and
keeps them with the tab's entry in its history instead, so that a reload still
finds them.

Signing in does not wait for it. The register page says where the link is
going, and the account page's "Email" row says whether the email is confirmed
and, until it is, sends a link. Should the backend refuse because the email
was confirmed elsewhere since, the row checks again and says so.

Until then the account menu reminds the user: a dot on its button and on its
Account row, whose hint reads "Confirm your email". `src/auth/email-status.js`
asks the backend for the profile, and `session.js` keeps the answer with the
session, for that account only. Once the answer is yes nothing is asked again,
since an email cannot be changed. The menu asks only on a page that needs a
session, as a refused token would otherwise send the user away from a page
such as this one, and not on the account page, which loads the profile anyway.
The account page and the confirm page report what they learn, so the dot goes
as soon as the email is confirmed.

## 🔑 Changing the password

The account page changes the password once the current one is confirmed. The
backend ends every session the account had and answers with a new token, which
`changePassword` in `src/auth/account.js` stores in place of the old one, so
this tab and any other open on the same browser stay signed in. Other devices
have to sign in again.

A new password has to be at least 8 characters long, here and on the register
and reset pages. The fields say so and check it before the backend is asked,
with a `minlength` that matches the backend's minimum. Its other refusals, such
as the account's email or the password the account already has, are explained
under the form.

Signing out the other devices, from the same page, works the same way: the
backend ends every session, and `signOutOtherSessions` keeps this one going
with the token it answers with.

## 📦 Downloading the account's data

"Your data" on the account page downloads a copy of everything the account
holds: the profile, the whole history, cleared entries included, and the
uploaded files, in one ZIP archive the backend builds. It is a single action,
so the row has no panel and nothing to confirm.

`exportData` in `src/auth/account.js` fetches the archive with `apiDownload`,
which calls the backend the way `apiFetch` does but hands back a Blob rather
than JSON, and `saveFile` in `src/shared/save-file.js` gives it to the browser
to save. The file is named after the day in the user's own time zone. The
backend allows only a few exports in a while, and explains a refusal under the
button.

While the backend builds the archive, the button itself shows a spinner and
"Preparing...", so nothing below the row appears or moves. It is marked
`aria-busy` rather than disabled, which would drop the keyboard's focus, and a
hidden status tells a screen reader the same. Once the browser has the file,
its own save prompt or download bar takes over. The page is never told whether
the file was saved or the prompt cancelled, so it reports neither.

`.busy-button` in `src/styles/components/busy-button.css` is the button's
look, and suits any single action that takes a moment: it stacks both labels in
one place, so the button keeps its width when they swap.

## 🗑️ Deleting the account

The "Danger zone" at the bottom of the account page deletes the account once
its password is typed in and a last question is answered. The backend removes
the account with its history, uploads and passkeys, and every session ends with
it, so `deleteAccount` in `src/auth/account.js` clears the stored session and
the page returns to the home page. A wrong password, or an administrator's
account, which the backend refuses to delete, is explained under the form.

Its red, in `.btn--danger` and `.btn-ghost--danger`, is kept for changes that
cannot be taken back. The fill comes from `--danger-fill`, which the dark theme
leaves as it is so the white text on it stays readable.

## 💬 Feedback on a recognition

Under an image's result the dashboard asks "Was this right?". Yes or No opens a
form that says so: the model was right, the image shows another animal it
knows, or one it does not. Another animal it knows is picked from the list
`GET /api/animals` gives, which the field offers as the user types;
one the list lacks is refused before it is sent. The user can add a comment,
and tick a box letting the image be used to train the model.

Once sent, the panel shows the answer and whether the model will learn from
it: not at all without the box ticked, and otherwise once an administrator has
accepted it. Change opens the form as it was, and Withdraw takes the answer
back after asking. A video's result asks nothing, as the backend takes feedback
on images alone.

`createFeedbackPanel` in `src/feedback/feedback-panel.js` is the whole of it,
and `src/feedback/feedback-text.js` words what was said. Every history card
shows the answer too, and any of the user's images opens in full over the
page, as the next section describes, which is how an older image gets its
feedback. The feedback page, from the account menu, lists everything the user
has said, to change or withdraw.

The admin page reviews what users let the model learn from. It sums the
feedback up, lists what waits for a decision with the animal each image would
be trained as, and downloads the accepted images, in a folder per animal, for
retraining the model; the backend's README describes that. An animal the model
does not know is marked "New animal", since learning one takes many more
images than a few.

## 🖼️ A recognition in full

Choosing one of the user's images opens its recognition in full over the page,
as the dashboard's result card shows the latest upload: an entry of the
dashboard's history, an image the search found, a collection card's photo, or
an image on the feedback page. It shows the image or video, the animal and how
sure the model was, where the user found it, their note, what the recognition
did for the collection and the achievements, and the feedback panel. The image opens as large as the window
allows from there, a link leads to the user's other images of the animal on
the search page, and Delete removes the recognition after asking.

From there the user can move on to the recognitions beside it, with the arrows
at the sides of the image, the arrow keys, or a swipe on a phone, where the
arrows are in the bar at the top. What comes next is what the page shows next:
the history's older recognition, the animal's other images the search found,
the next animal's best image in the collection, or the next on the feedback
page. At the end of a page of the history or of the feedback the next page is
loaded, and the list underneath turns to it.

- The page hands `showRecognition` its `list`, and `createSeries` in
  `src/recognition/series.js` keeps the user's place in it. A list shown a page
  at a time also gives `turnTo`, which turns the page.
- `src/recognition/series-nav.js` draws the arrows and the count, and
  `src/recognition/swipe.js` tells a swipe from a scroll or a tap.
- The dialog keeps its height, so the arrows stay under the pointer.
- What a recognition found and earned is asked for only once the user stays on
  it, rather than for each they pass by.

The page underneath catches up with a change made there: the dashboard redraws
or removes the entry, and the result card if it shows the same one, the search
runs again after a deletion, and the collection and feedback pages load again.

`createRecognitionView` in `src/recognition/recognition-view.js` draws a
recognition for both the result card and the dialog, and `showRecognition` in
`src/recognition/recognition-dialog.js` opens the dialog, which is built once,
in script. It is a modal `<dialog>`: its close button, Escape, a click beside
it and the browser's Back button close it, and the focus returns to what opened
it, or to what the page drew in its place, or to the one the user moved on to,
which `markRecognition` in `src/recognition/recognition-mark.js` lets it find. `closingOnBack` in
`src/shared/close-on-back.js` has Back close the confirmation and the image
viewer too, one at a time, as people on a phone expect, and takes a `mayClose`
for a dialog that has to ask first. `deleteAfterAsking` in
`src/recognition/deletion.js` asks before deleting, wherever Delete is pressed.

The search and the collection answer whole recognitions, so the dialog needs
nothing more to show one; see the backend's README. The admin page keeps the
plain image viewer, as it reviews other users' images.

## 📍 Where an animal was found

A recognition in full, of an image or a video, says where the user found the
animal, on the result card and in the dialog alike. Until there is a place, "Add
where you found it" asks for one on a map. After, "See where you found it"
opens it in Google Maps in a new tab, with Change and Remove beside it. The link
needs no key, and Google is told of the place only once it is followed.

`createPlacePanel` in `src/place/place-panel.js` draws that part, and `pickPlace`
in `src/place/place-picker.js` asks for the place, in a modal dialog built once.
The pin stays in the middle and the map moves under it, by dragging, by the
arrow keys, or by pressing a spot, which brings it to the middle. So a finger, a
mouse and the keyboard all pick the same way. It opens at the place there is, or
else at the one picked last on the page, or else at the whole world, which has
to be moved before it can be saved.

The map is [Leaflet](https://leafletjs.com) with OpenStreetMap's tiles, in
`src/place/place-map.js`. That module, Leaflet and its styles load only once the
picker is opened. The tiles are given free, with no promise that they are always
there, under a [policy](https://operations.osmfoundation.org/policies/tiles/)
that asks for the credit on the map to stay. Without them only the picker
suffers, and another provider is a change of `TILES_URL`, the credit, and the
`Caddyfile`.

Only the user is ever told the place, which the backend sees to; see its README.
Clearing the history deletes the places, as it does the notes below, which the
question before it says.

## 📝 Notes

Under the place, "Add a note" lets the user write down whatever they want to
remember about a recognition, of an image or a video, in up to 500 characters.
After, the note is shown there on the lines it was written on, with Edit beside
it. Saving it empty removes it. The editor says that only the user can see it,
as the comment on the feedback further down can be read by an administrator, and
the backend keeps it so; see its README.

`createNotePanel` in `src/note/note-panel.js` draws that part and saves the note,
and `editNote` in `src/note/note-editor.js` has it written, in a modal dialog
built once. What was written is not lost by accident: Escape and Back ask first,
one that could not be saved stays in the editor to try again, and an upload that
finishes meanwhile redraws the result card without touching the editor. Cancel
closes it without asking. The note is put on the page as text, never as markup.

## 🏆 Collection

The collection page, linked from the bar, has a card for every animal the
model knows, and the user fills it in by finding them. A recognition finds an
animal when the model was sure enough of it, or when the user says, through
the feedback above, that the image shows it: the animal the model named when
it was right, or the one they named instead. A bar at the top says how many are
found out of how many, and the cards can be narrowed to the found ones or those
still to find.

A found card shows the image that shows the animal best, one the user
confirmed before one the model was only sure of, which opens its recognition
in full, how many times it was found and when first. Its name links to
the animal's images on the search page. An animal found only in videos, or in
images since cleared from the history, has no image to show, so its card shows
a tick instead, and one still to find a lock.

Under each result the dashboard says what the recognition did for the
collection: a first find, with how far the collection is and a link to it, an
animal found already, or one the model was not sure enough of, which saying it
was right adds. A video's result can only say that the model was not sure
enough, as a video takes no feedback. `initCollectionNote` in
`src/recognition/collection-note.js` asks `GET /api/recognitions/{id}/find`
each time a result is shown and again once its feedback changes, and
`describeFind` in `src/collection/find-text.js` words the answer. If the call
fails, the result is shown without the line.

`getCollection` in `src/api/recognitions.js` reads every animal in one call,
and the filter, `filterAnimals` in `src/collection/filter.js`, only redraws the
cards from what the page holds. Feedback given in full, or a deletion, can
change the collection and the achievements, so the page reads both again after
either. The backend decides what counts as found; see its README. The statistics page reads the same call for its "Animals found"
tile, which leaves the rest of the page in place if it fails.

## 🏅 Achievements

The user goes up through levels by finding animals, and earns badges for what
they do, such as finding an animal in a video or saying whether the model was
right ten times. The backend decides both from the user's recognitions each
time it is asked, so what the user says of a recognition, or deleting one, can
change them; see its README for the levels and badges there are.

The collection page shows the level along its bar, as the levels count the
same animals: a mark cut through the bar where each level falls, and under it
the level the user is at and how many more animals the next one needs. Below
the bar, under Badges, each badge has a card with its picture, what earns it,
and when it was earned, or how far the user is towards it. `getAchievements`
in `src/api/achievements.js` reads them in one call, alongside the collection
rather than after it, and if it fails the page says so under Badges and
leaves the collection in place.

Under each result, below the collection's line, the dashboard says what the
recognition earned: a level it took the user up to, and the badges it earned
them, with a link to the collection page. As with the collection's line, it is asked
for each time a result is shown and again once its feedback changes, and left
out if the call fails. Both lines share `initRecognitionNote` in
`src/recognition/recognition-note.js`, which draws only the answer for the
recognition still shown.

- `src/achievements/achievement-text.js` words the level, the badges and what a
  recognition earned, and places the level marks.
- `src/achievements/badge-card.js` gives each badge its picture by its `id`. A
  badge the backend adds before the frontend knows it gets a plain one, so it
  can be added in the backend alone, and given a picture here later.
- The days in a row are counted in the viewer's time zone, which
  `userTimeZone` in `src/shared/time-zone.js` sends with both calls.

## 🌗 Themes

The site has a light and a dark theme. It is light until the user picks dark
from the switch in the account menu, and the choice is kept in `localStorage`
under `theme`.

- `public/theme-init.js` runs in each page's `<head>` and sets
  `<html data-theme="light|dark">` before the first paint, so a dark page never
  flashes light. Every new page needs the same `<script>` tag.
- `src/shared/theme.js` keeps the page in step afterwards, including with a
  choice made in another tab.
- `src/styles/base/tokens.css` defines every colour as a variable on `:root`
  and gives the dark values under `:root[data-theme="dark"]`. New rules should
  use the variables rather than fixed colours, so that they work in both themes.

## 🧩 Adding a page

Every page starts the same way, through `initPage` in `src/shared/page.js`. It
lets in only who the page is for, sending anyone else to the login page or the
dashboard, then follows the theme and draws the navigation:

```js
if (initPage(PAGE_ACCESS.SIGNED_IN)) {
  // Set the page up.
}
```

1. Add the HTML file to `pages/`, with the `theme-init.js` script in its
   `<head>`, `/src/styles/main.css` as its only stylesheet, the two icon
   links the other pages have, and its module.
2. List it as an entry point in `vite.config.js`, and its path in
   `src/shared/pages.js` if anything links or redirects to it.
3. Give it a module in `src/pages/` that calls `initPage` with
   `PAGE_ACCESS.ANYONE`, `SIGNED_IN` or `ADMIN`. The backend's calls go in
   `src/api/`, and parts big enough to stand alone in a folder named after the
   page, as the dashboard's do.
4. Put its styles in `src/styles/pages/`, and import the file in `main.css`.

## 🛡️ What a page may load

The `Caddyfile` sends a `Content-Security-Policy` with every page, which has the
browser load and call only this site, but for the map's tiles, which are images
from OpenStreetMap. A script from anywhere else does not run,
and neither does one written into the page, which protects the session token
kept in `localStorage`. So on a page:

- scripts and styles go in files, never in a `<script>`, a `style` or an `onclick`
  of the markup. Setting `element.style` from a module is fine;
- fonts, icons and libraries come from npm and are built in, not from a CDN.

The dev server does not send the policy, so `src/content-policy.test.js` checks
the pages, the modules and the stylesheets against it. A page that needs
something new, such as the device's location, needs the `Permissions-Policy`
beside it changed too.

## 🎨 Styles

Every page links `src/styles/main.css` alone, and the build joins what it
imports into one stylesheet. The imports are grouped by folder, and the order
is the cascade's: `base/`, `layout/`, `components/`, `pages/`, then
`utilities/`, which comes last so that its single-purpose classes win. Within a
folder a file goes after whatever it overrides. A piece more than one page
uses, or could, belongs in `components/` rather than in a page's file.

The home page alone also links `src/styles/font-awesome.css`, for its icons.

## 📁 Project Structure

```
index.html                Home page
pages/                    One HTML file per page (each is a build entry point)
public/                   Static files served from the root, e.g. /logo.png
  theme-init.js           Sets the theme before the first paint
  favicon.svg             The tab's icon, a paw, lighter on a dark browser theme
  phone-icon.png          The same paw on white, for a phone's home screen
src/
  api/client.js           fetch wrapper: base URL, bearer token, error handling
  api/recognitions.js     Uploads, the history, the search, the statistics and the collection
  api/achievements.js     The user's level and badges, and what one recognition earned
  api/admin.js            The admin page's users, feedback review and audit log
  api/feedback.js         Giving, listing and withdrawing feedback, and the animals the model knows
  api/places.js           Setting and removing where an animal was found
  api/notes.js            Setting and removing the user's note on a recognition
  auth/session.js         Token storage and the page guard
  auth/authentication.js  Registering, signing in, confirming an email and resetting a password
  auth/emailed-link.js    Reads the address and token of an emailed link
  auth/email-status.js    Whether the email is confirmed, for the account menu's reminder
  auth/passkeys.js        WebAuthn ceremonies, one function each
  auth/account.js         Account changes that keep this session going
  account/setting.js      A settings row that opens in place
  account/                The account page's header and one module per setting
  admin/                  The admin page's table pieces and its feedback review
  dashboard/              The dashboard's upload forms and result card
  recognition/            One recognition shown in full, on the result card or in its dialog, with its lines, its deletion, a video's breakdown and the way to the ones beside it
  feedback/               The panel that asks whether the model was right, and its wording
  place/                  Where the user found an animal: its part of a recognition, and the map a place is picked on
  note/                   What the user wrote down about a recognition: its part of one, and the editor it is written in
  collection/             Which of the collection's animals its filter shows, and what a find says
  achievements/           The level along the collection's bar, the badge cards, and their wording
  statistics/             The statistics page's activity chart
  shared/page.js          initPage, which every page starts with
  shared/account-menu.js  The settings menu: account, feedback, admin, theme and sign out
  shared/close-on-back.js  Has the Back button close a modal dialog rather than leave the page
  shared/confirm.js       The modal confirmation, built in script
  shared/disclosure.js    Open and close handling shared by the bar's menus
  shared/dom.js           Builds an element with its class and its text, and a ghost button
  shared/feedback.js      Inline error, progress and success messages
  shared/format.js        Dates, counts and file sizes, as the user's locale writes them
  shared/history.js       A recognition in the shape the pages use, and a history entry's card with its feedback
  shared/icons.js         The outline icons the menus, the cards and the badges draw
  shared/image-viewer.js  Shows an image as large as the window allows
  shared/latest.js        Tells whether a request is still the last one made, so that a late answer is dropped
  shared/nav.js           Session-aware navigation
  shared/pager.js         The Previous and Next controls under a list the backend sends a page at a time
  shared/pages.js         The path of each page, for links and redirects
  shared/password-toggle.js  Showing, masking and emptying password fields
  shared/save-file.js     Saves a file the page holds as a download
  shared/signed-in-user.js  Who is signed in, as the menu and account page show it
  shared/theme.js         The theme choice, stored and applied
  shared/theme-switch.js  The light and dark control
  shared/time-zone.js     The viewer's time zone, which the backend counts days in
  pages/                  One module per page
  styles/main.css         The one stylesheet, which imports the folders below
  styles/base/            The palette, the bare elements and the shared animations
  styles/layout/          The bar, `main`, the footer and the frame of the wide pages
  styles/components/      Pieces more than one page uses, a file each
  styles/pages/           What belongs to one page alone
  styles/utilities/       Single-purpose classes, such as .visually-hidden
```
