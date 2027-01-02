/**
 * The place of one recognition in the list a page shows it in, from which the
 * user can move on to the ones beside it.
 *
 * It keeps the list as it was given, so what changes on the page meanwhile,
 * such as one leaving the feedback list once its feedback is withdrawn, does
 * not lose the user's place. Turning the page allows for what has moved from
 * one page to another since.
 *
 * @param recognition the one to start from.
 * @param list `{ recognitions }` in the page's own order, which holds it. For a
 *   longer list the page shows a page of at a time, also `{ page, pageSize,
 *   totalCount }` as the backend answers them, and `turnTo(page)`, which shows
 *   another page of it and answers with a promise of that page's list, or of
 *   null when it could not be shown.
 */
export function createSeries(recognition, list) {
  let shown = recognition;
  let current = withPages(list);
  let isMoving = false;

  const indexIn = ({ recognitions }) => recognitions.findIndex(({ id }) => id === shown.id);
  const position = () => (current.page - 1) * current.pageSize + indexIn(current) + 1;
  const beside = (step) => current.recognitions[indexIn(current) + step];

  const turn = async (step) => {
    const turned = await current.turnTo(current.page + step);
    if (!turned) {
      return null;
    }

    // By how many the list has shrunk since, going on, or grown, going back.
    // That many of the page turned to have moved onto the one just left.
    const moved = (current.totalCount - turned.totalCount) * step;
    const index = indexIn(turned);

    if (moved > 0 && index === -1) {
      const left = await current.turnTo(current.page);
      return settleOn(left, step > 0 ? current.pageSize - moved : moved - 1);
    }

    // The one shown may have moved onto the page turned to, and is then passed
    // over rather than shown twice.
    const from = index === -1 && step < 0 ? turned.recognitions.length : index;
    return settleOn(turned, from + step);
  };

  const settleOn = (turned, index) => {
    const next = turned?.recognitions[index];

    if (next) {
      current = withPages(turned);
    }

    return next ?? null;
  };

  return {
    /** Where the recognition shown is in the whole list, counted from 1. */
    get position() {
      return position();
    },

    /** How many recognitions the whole list has. */
    get total() {
      return current.totalCount;
    },

    /**
     * The recognition that `step` leads to, 1 for the next and -1 for the
     * previous, when the page shown holds it.
     */
    beside,

    /**
     * Whether there is one to move to, which there is not while a move is
     * still under way.
     */
    canMove: (step) => {
      const target = position() + step;
      return !isMoving && target >= 1 && target <= current.totalCount;
    },

    /**
     * Moves on by `step`, turning the page's list when it has to.
     *
     * @returns a promise of the recognition now shown, or of null when it
     *   could not be loaded, and the one before is still shown.
     */
    move: async (step) => {
      isMoving = true;

      try {
        const next = beside(step) ?? (await turn(step));
        shown = next ?? shown;
        return next;
      } finally {
        isMoving = false;
      }
    },
  };
}

// A list given whole is its own one page.
function withPages(list) {
  const { length } = list.recognitions;
  return { page: 1, pageSize: length, totalCount: length, turnTo: async () => null, ...list };
}
