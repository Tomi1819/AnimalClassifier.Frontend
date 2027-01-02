import { describeBadgeCount } from "../achievements/achievement-text.js";
import { createBadgeCard } from "../achievements/badge-card.js";
import { renderLevelSummary } from "../achievements/level-summary.js";
import { getAchievements } from "../api/achievements.js";
import { getCollection } from "../api/recognitions.js";
import { COLLECTION_FILTER, filterAnimals, isFound } from "../collection/filter.js";
import { showRecognition } from "../recognition/recognition-dialog.js";
import { markRecognition } from "../recognition/recognition-mark.js";
import { createElement } from "../shared/dom.js";
import { hideMessage, showError } from "../shared/feedback.js";
import { formatCalendarDate } from "../shared/format.js";
import { fromRecognition } from "../shared/history.js";
import { svgIcon } from "../shared/icons.js";
import { trackLatest } from "../shared/latest.js";
import { initPage, PAGE_ACCESS } from "../shared/page.js";
import { animalSearchPage, DASHBOARD_PAGE } from "../shared/pages.js";
import { userTimeZone } from "../shared/time-zone.js";

const count = new Intl.NumberFormat();
const share = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 0 });

// The animals the page holds, which are none until the collection loads, and
// which of them the filter shows.
let shownAnimals = null;
let shownFilter = COLLECTION_FILTER.ALL;

const startCollectionRequest = trackLatest();
const startAchievementsRequest = trackLatest();

if (initPage(PAGE_ACCESS.SIGNED_IN)) {
  const page = collectPageElements();

  initFilters(page);
  await showCollectionAndAchievements(page);
}

function collectPageElements() {
  return {
    content: document.getElementById("collectionContent"),
    status: document.getElementById("collectionStatus"),
    figure: document.getElementById("collectionFigure"),
    track: document.getElementById("collectionTrack"),
    fill: document.getElementById("collectionFill"),
    levelSummary: document.getElementById("levelSummary"),
    badges: document.getElementById("badges"),
    badgesSummary: document.getElementById("badgesSummary"),
    badgesStatus: document.getElementById("badgesStatus"),
    badgeGrid: document.getElementById("badgeGrid"),
    filters: [...document.querySelectorAll("[data-collection-filter]")],
    grid: document.getElementById("collectionGrid"),
    empty: document.getElementById("collectionEmpty"),
  };
}

// Neither waits for the other, and a failure of the achievements leaves the
// collection in place. Saying whether the model was right about an image, or
// deleting it, can change both, so they are loaded again after either.
function showCollectionAndAchievements(page) {
  return Promise.all([showCollection(page), showAchievements(page)]);
}

async function showCollection(page) {
  const isLatest = startCollectionRequest();
  let collection;

  try {
    collection = await getCollection();
  } catch (error) {
    if (!isLatest()) {
      return;
    }

    console.error("Failed to load the collection:", error);
    page.content.hidden = true;
    showError(page.status, error.message);
    return;
  }

  if (!isLatest()) {
    return;
  }

  hideMessage(page.status);
  page.content.hidden = false;
  shownAnimals = collection.animals;
  renderProgress(page, collection);
  renderFilterCounts(page);
  renderAnimals(page);
  page.content.removeAttribute("aria-busy");
}

function renderProgress(page, { foundCount, knownCount }) {
  // A model that knows no animal leaves nothing to find, rather than a share
  // that is not a number.
  const fraction = knownCount > 0 ? foundCount / knownCount : 0;

  page.figure.replaceChildren(
    createElement("strong", "", count.format(foundCount)),
    ` of ${count.format(knownCount)} · ${share.format(fraction)}`,
  );
  page.fill.style.width = `${fraction * 100}%`;
}

/* -------------------------------------------------------------------------
   Achievements

   The level counts the same animals as the bar, so it is shown along it; the
   badges have a section of their own.
   ------------------------------------------------------------------------- */

async function showAchievements(page) {
  const isLatest = startAchievementsRequest();
  let achievements;

  try {
    achievements = await getAchievements(userTimeZone());
  } catch (error) {
    if (!isLatest()) {
      return;
    }

    console.error("Failed to load the achievements:", error);
    page.levelSummary.hidden = true;
    page.badgeGrid.hidden = true;
    showError(page.badgesStatus, error.message);
    page.badges.removeAttribute("aria-busy");
    return;
  }

  if (!isLatest()) {
    return;
  }

  hideMessage(page.badgesStatus);
  page.levelSummary.hidden = false;
  page.badgeGrid.hidden = false;
  renderLevelSummary(page.levelSummary, page.track, achievements);
  page.badgesSummary.textContent = describeBadgeCount(achievements.badges);
  page.badgeGrid.replaceChildren(...achievements.badges.map(createBadgeCard));
  page.badges.removeAttribute("aria-busy");
}

/* -------------------------------------------------------------------------
   Filter

   Every animal arrives at once, so a filter only redraws the cards from what
   the page holds, without asking the backend again.
   ------------------------------------------------------------------------- */

function initFilters(page) {
  for (const button of page.filters) {
    button.addEventListener("click", () => {
      for (const other of page.filters) {
        const isSelected = other === button;
        other.classList.toggle("is-active", isSelected);
        other.setAttribute("aria-pressed", String(isSelected));
      }

      shownFilter = button.dataset.collectionFilter;
      renderAnimals(page);
    });
  }
}

function renderFilterCounts(page) {
  for (const button of page.filters) {
    const animals = filterAnimals(shownAnimals, button.dataset.collectionFilter);
    button.querySelector("[data-filter-count]").textContent = count.format(animals.length);
  }
}

function renderAnimals(page) {
  // The placeholders stay until the collection loads.
  if (!shownAnimals) {
    return;
  }

  const shown = filterAnimals(shownAnimals, shownFilter);
  const bestImages = new Map(
    shown.filter(({ bestImage }) => bestImage).map((animal) => [animal, fromRecognition(animal.bestImage)]),
  );
  // Giving feedback on an image, or deleting it, changes what is found. The
  // other images are those of the animals shown.
  const open = (recognition) => {
    const onChange = () => showCollectionAndAchievements(page);
    showRecognition(recognition, {
      list: { recognitions: [...bestImages.values()] },
      onFeedbackChange: onChange,
      onDeleted: onChange,
    });
  };

  page.grid.replaceChildren(...shown.map((animal) => createAnimalCard(animal, bestImages.get(animal), open)));
  page.grid.hidden = shown.length === 0;
  page.empty.replaceChildren(...describeEmpty(shownFilter));
  page.empty.hidden = shown.length > 0;
}

function describeEmpty(filter) {
  switch (filter) {
    case COLLECTION_FILTER.FOUND: {
      const upload = createElement("a", "", "Upload an image");
      upload.href = DASHBOARD_PAGE;
      return ["You have not found any animal yet. ", upload, " and the animal in it joins your collection."];
    }
    case COLLECTION_FILTER.NOT_FOUND:
      return ["You have found every animal the model knows. Well done!"];
    default:
      return ["The model knows no animals to collect yet."];
  }
}

/* -------------------------------------------------------------------------
   Cards
   ------------------------------------------------------------------------- */

// bestImage is the recognition of the image that shows the animal best, if
// there is one, which onOpen is called with once the user chooses it.
function createAnimalCard(animal, bestImage, onOpen) {
  const found = isFound(animal);

  const card = createElement("li", found ? "collection-card is-found" : "collection-card");
  card.append(createPhoto(animal, bestImage, found, onOpen), createCardBody(animal, found));
  return card;
}

// The image that shows the animal best, which opens its recognition in full
// over the page. An animal without one shows whether it is found instead.
function createPhoto({ animalName }, recognition, found, onOpen) {
  if (!recognition) {
    return createPhotoPlaceholder(found);
  }

  const image = createElement("img");
  image.src = recognition.url;
  // The button's label names the image, so the image itself stays silent.
  image.alt = "";
  image.loading = "lazy";

  const button = createElement("button", "collection-card__photo");
  button.type = "button";
  button.setAttribute("aria-label", `Open your best ${animalName} image`);
  button.append(image);
  // The cards are drawn again after a change, which the focus finds its way
  // back to by it.
  markRecognition(button, recognition.id);
  button.addEventListener("click", () => onOpen(recognition));

  // A link that has run out, or a file deleted since, leaves the card as one
  // without an image rather than a broken one.
  image.addEventListener("error", () => button.replaceWith(createPhotoPlaceholder(found)), {
    once: true,
  });

  return button;
}

function createPhotoPlaceholder(found) {
  const placeholder = createElement("div", "collection-card__photo collection-card__photo--empty");
  placeholder.innerHTML = svgIcon(found ? "found" : "locked", "collection-card__icon");
  return placeholder;
}

function createCardBody({ animalName, count: finds, dateFirstRecognized, bestImage }, found) {
  const name = createElement("h3", "collection-card__name");

  // The search shows the images still in the history, so only an animal with
  // one has anything there to see.
  if (bestImage) {
    const link = createElement("a", "", animalName);
    link.href = animalSearchPage(animalName);
    link.title = `View ${animalName} images`;
    name.append(link);
  } else {
    name.textContent = animalName;
  }

  const body = createElement("div", "collection-card__body");
  body.append(name);

  if (found) {
    body.append(
      createElement("p", "collection-card__meta", describeFinds(finds)),
      createElement("p", "collection-card__meta", `First on ${formatCalendarDate(dateFirstRecognized)}`),
    );
  } else {
    body.append(createElement("p", "collection-card__meta", "Not found yet"));
  }

  return body;
}

function describeFinds(finds) {
  return finds === 1 ? "Found once" : `Found ${count.format(finds)} times`;
}
