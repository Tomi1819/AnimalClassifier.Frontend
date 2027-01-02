/**
 * The place of one recognition in the list a page shows it in, from which the
 * user can move on to the ones beside it.
 *
 * It keeps the list as it was given, so what changes on the page meanwhile,
 * such as one leaving the feedback list once its feedback is withdrawn, does
 * not lose the user's place.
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

  // The one shown may be on the page turned to as well, when an upload has
  // pushed it there, and is then passed over rather than shown twice.
  const turn = async (step) => {
    const turned = await current.turnTo(current.page + step);
    if (!turned) {
      return null;
    }

    const index = indexIn(turned);
    const next =
      step > 0
        ? turned.recognitions[index + 1]
        : turned.recognitions[(index === -1 ? turned.recognitions.length : index) - 1];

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
