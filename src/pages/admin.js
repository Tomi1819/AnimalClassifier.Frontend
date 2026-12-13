import {
  getAuditLog,
  getUserHistory,
  getUsers,
  grantAdmin,
  lockUser,
  revokeAdmin,
  unlockUser,
} from "../api/admin.js";
import { initFeedbackReview } from "../admin/feedback-review.js";
import { createBadge, createCell, createEmptyRow } from "../admin/table.js";
import { askToConfirm } from "../shared/confirm.js";
import { createGhostButton } from "../shared/dom.js";
import { hideMessage, showError, showSuccess } from "../shared/feedback.js";
import { formatDate } from "../shared/format.js";
import { createHistoryCard, fromRecognition } from "../shared/history.js";
import { trackLatest } from "../shared/latest.js";
import { initPage, PAGE_ACCESS } from "../shared/page.js";
import { renderPager } from "../shared/pager.js";

// Every change on this page ends the user's sessions.
const SIGNED_OUT_NOTE = "The user will be signed out.";

const USER_CHANGES = {
  lock: {
    label: "Lock",
    question: (email) => `Lock ${email}? They will not be able to sign in until unlocked.`,
    done: "The account is locked.",
    apply: lockUser,
  },
  unlock: {
    label: "Unlock",
    question: (email) => `Unlock ${email}?`,
    done: "The account is unlocked.",
    apply: unlockUser,
  },
  grantAdmin: {
    label: "Make admin",
    question: (email) => `Make ${email} an administrator?`,
    done: "The user is now an administrator.",
    apply: grantAdmin,
  },
  revokeAdmin: {
    label: "Remove admin",
    question: (email) => `Remove ${email} as an administrator?`,
    done: "The user is no longer an administrator.",
    apply: revokeAdmin,
  },
};

const AUDIT_ACTIONS = {
  Lock: "Locked",
  Unlock: "Unlocked",
  GrantAdmin: "Made admin",
  RevokeAdmin: "Removed admin",
};

// The search and the page of the users on screen.
let shownUsers = { search: "", page: 1 };

// The search and the page of users last asked for, which a change reloads. They
// may still be on their way, and reloading the ones on screen would drop them.
// The search box is not read for them, as it may hold a term not searched for yet.
let requestedUsers = shownUsers;

const startUsersRequest = trackLatest();
const startHistoryRequest = trackLatest();

if (initPage(PAGE_ACCESS.ADMIN)) {
  const page = collectPageElements();
  initSearch(page);
  page.closeHistory.addEventListener("click", () => {
    // A page still on its way would open the history again.
    startHistoryRequest();
    page.historySection.hidden = true;
    hideMessage(page.historyError);
  });

  await Promise.all([searchUsers(page), showAuditLog(page, 1), initFeedbackReview()]);
}

// What fails to load says so on a line of its own, which goes once it loads. The
// status line is for the changes made to users, which a reload must not wipe.
function collectPageElements() {
  return {
    status: document.getElementById("adminStatus"),
    usersError: document.getElementById("usersError"),
    historyError: document.getElementById("historyError"),
    auditError: document.getElementById("auditError"),
    searchForm: document.getElementById("userSearchForm"),
    searchInput: document.getElementById("userSearch"),
    usersBody: document.getElementById("usersBody"),
    usersPager: document.getElementById("usersPager"),
    auditBody: document.getElementById("auditBody"),
    auditPager: document.getElementById("auditPager"),
    historySection: document.getElementById("historySection"),
    historyTitle: document.getElementById("historyTitle"),
    historyEmpty: document.getElementById("historyEmpty"),
    historyList: document.getElementById("historyList"),
    historyPager: document.getElementById("historyPager"),
    closeHistory: document.getElementById("closeHistory"),
  };
}

/* -------------------------------------------------------------------------
   Users
   ------------------------------------------------------------------------- */

function initSearch(page) {
  page.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    searchUsers(page);
  });
}

function searchUsers(page) {
  return showUsers(page, page.searchInput.value.trim(), 1);
}

async function showUsers(page, search, pageNumber) {
  const isLatest = startUsersRequest();
  const request = { search, page: pageNumber };
  requestedUsers = request;

  try {
    const result = await getUsers(search, pageNumber);
    if (!isLatest()) {
      return;
    }

    shownUsers = request;
    page.usersBody.replaceChildren(
      ...(result.items.length > 0
        ? result.items.map((user) => createUserRow(page, user))
        : [createEmptyRow("No users match the search.", 5)]),
    );
    renderPager(page.usersPager, result, (next) => showUsers(page, search, next));
    hideMessage(page.usersError);
    // It was about one of the users these have replaced.
    hideMessage(page.historyError);
  } catch (error) {
    if (!isLatest()) {
      return;
    }

    // The users on screen stay there, so they are the ones to reload.
    requestedUsers = shownUsers;
    console.error("Could not load the users:", error);
    showError(page.usersError, error.message);
  }
}

function createUserRow(page, user) {
  const name = document.createElement("span");
  name.className = "admin-table__name";
  name.textContent = user.fullName;

  const email = document.createElement("span");
  email.className = "admin-table__email";
  email.textContent = user.email;

  const status = [];
  if (user.isAdmin) {
    status.push(createBadge("Admin", "badge"));
  }
  if (user.isLocked) {
    status.push(createBadge("Locked", "badge badge--locked"));
  }

  const actions = createCell(
    createGhostButton("History", () => showHistory(page, user, 1)),
    createChangeButton(page, user, user.isLocked ? "unlock" : "lock"),
    createChangeButton(page, user, user.isAdmin ? "revokeAdmin" : "grantAdmin"),
  );
  actions.className = "admin-table__actions";

  const row = document.createElement("tr");
  row.append(
    createCell(name, email),
    createCell(formatDate(user.dateRegistered)),
    createCell(user.recognitionCount),
    createCell(...status),
    actions,
  );
  return row;
}

function createChangeButton(page, user, change) {
  return createGhostButton(USER_CHANGES[change].label, () => changeUser(page, user, change));
}

async function changeUser(page, user, change) {
  const { question, done, apply } = USER_CHANGES[change];

  if (!(await askToConfirm(question(user.email), SIGNED_OUT_NOTE))) {
    return;
  }

  try {
    await apply(user.id);
    showSuccess(page.status, done);
    await Promise.all([
      showUsers(page, requestedUsers.search, requestedUsers.page),
      showAuditLog(page, 1),
    ]);
  } catch (error) {
    console.error(`Could not ${USER_CHANGES[change].label.toLowerCase()} the user:`, error);
    // The backend explains a refused change, such as an administrator
    // changing their own account.
    showError(page.status, error.message);
  }
}


async function showHistory(page, user, pageNumber) {
  const isLatest = startHistoryRequest();

  try {
    const result = await getUserHistory(user.id, pageNumber);
    if (!isLatest()) {
      return;
    }

    page.historyTitle.textContent = `History of ${user.email}`;
    page.historyList.replaceChildren(
      ...result.items.map((item) => createHistoryCard(fromRecognition(item))),
    );
    page.historyEmpty.hidden = result.totalCount > 0;
    page.historyPager.hidden = result.totalCount <= result.pageSize;
    renderPager(page.historyPager, result, (next) => showHistory(page, user, next));
    hideMessage(page.historyError);
    page.historySection.hidden = false;
    page.historySection.scrollIntoView({ behavior: "smooth" });
  } catch (error) {
    if (!isLatest()) {
      return;
    }

    console.error("Could not load the history:", error);
    showError(page.historyError, error.message);
  }
}

/* -------------------------------------------------------------------------
   Audit log
   ------------------------------------------------------------------------- */

async function showAuditLog(page, pageNumber) {
  try {
    const result = await getAuditLog(pageNumber);

    page.auditBody.replaceChildren(
      ...(result.items.length > 0
        ? result.items.map(createAuditRow)
        : [createEmptyRow("No changes have been made yet.", 4)]),
    );
    renderPager(page.auditPager, result, (next) => showAuditLog(page, next));
    hideMessage(page.auditError);
  } catch (error) {
    console.error("Could not load the audit log:", error);
    showError(page.auditError, error.message);
  }
}

function createAuditRow({ action, datePerformed, adminEmail, userEmail }) {
  const row = document.createElement("tr");
  row.append(
    createCell(formatDate(datePerformed)),
    createCell(adminEmail),
    createCell(AUDIT_ACTIONS[action] ?? action),
    createCell(userEmail),
  );
  return row;
}
