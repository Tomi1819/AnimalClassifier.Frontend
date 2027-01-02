import { describe, expect, it, vi } from "vitest";
import { createSeries } from "./series.js";

const [A, B, C, D, E] = [1, 2, 3, 4, 5].map((id) => ({ id }));

// The first of a history's two pages.
const firstPage = (turnTo) => ({ recognitions: [A, B], page: 1, pageSize: 2, totalCount: 4, turnTo });
const secondPage = (turnTo) => ({ recognitions: [C, D], page: 2, pageSize: 2, totalCount: 4, turnTo });

describe("createSeries", () => {
  it("moves through a list given whole, as far as its ends", async () => {
    const series = createSeries(B, { recognitions: [A, B, C] });
    expect([series.position, series.total]).toEqual([2, 3]);

    expect(await series.move(1)).toBe(C);
    expect(series.position).toBe(3);
    expect(series.canMove(1)).toBe(false);

    await series.move(-1);
    expect(await series.move(-1)).toBe(A);
    expect(series.canMove(-1)).toBe(false);
  });

  it("has nowhere to go from the only one", () => {
    const series = createSeries(A, { recognitions: [A] });

    expect(series.canMove(1) || series.canMove(-1)).toBe(false);
  });

  it("turns the page past its last one", async () => {
    const turnTo = vi.fn().mockResolvedValue(secondPage());
    const series = createSeries(B, firstPage(turnTo));

    expect(series.beside(1)).toBeUndefined();
    expect(await series.move(1)).toBe(C);

    expect(turnTo).toHaveBeenCalledWith(2);
    expect(series.position).toBe(3);
  });

  it("turns back to the last one of the page before", async () => {
    const turnTo = vi.fn().mockResolvedValue(firstPage());
    const series = createSeries(C, secondPage(turnTo));

    expect(await series.move(-1)).toBe(B);

    expect(turnTo).toHaveBeenCalledWith(1);
    expect(series.position).toBe(2);
  });

  // An upload that finishes meanwhile pushes the last of a page onto the next.
  it("does not show the same one again when it has moved onto the next page", async () => {
    const turnTo = async () => ({ recognitions: [B, C], page: 2, pageSize: 2, totalCount: 5 });
    const series = createSeries(B, firstPage(turnTo));

    expect(await series.move(1)).toBe(C);
    expect([series.position, series.total]).toEqual([4, 5]);
  });

  // Withdrawing feedback takes it out of its list, and what follows moves up.
  it("does not pass over one that moved up onto the page before", async () => {
    const pages = { 1: [A, C], 2: [D] };
    const turnTo = vi.fn(async (page) => ({ recognitions: pages[page], page, pageSize: 2, totalCount: 3, turnTo }));
    const series = createSeries(B, firstPage(turnTo));

    expect(await series.move(1)).toBe(C);
    expect([series.position, series.total]).toEqual([2, 3]);
    expect(await series.move(1)).toBe(D);
  });

  // An upload that finishes meanwhile pushes the last of a page onto the next.
  it("does not pass over one that moved down onto the page after", async () => {
    const pages = { 1: [E, A], 2: [B, C], 3: [D] };
    const turnTo = vi.fn(async (page) => ({ recognitions: pages[page], page, pageSize: 2, totalCount: 5, turnTo }));
    const series = createSeries(C, secondPage(turnTo));

    expect(await series.move(-1)).toBe(B);
    expect(await series.move(-1)).toBe(A);
  });

  it("stays where it is when the page cannot be turned, and can try again", async () => {
    const turnTo = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(secondPage());
    const series = createSeries(B, firstPage(turnTo));

    expect(await series.move(1)).toBeNull();
    expect(series.position).toBe(2);

    expect(await series.move(1)).toBe(C);
  });

  it("does not move on while a page is still being turned", async () => {
    const page = Promise.withResolvers();
    const series = createSeries(B, firstPage(() => page.promise));

    const moved = series.move(1);
    expect(series.canMove(1)).toBe(false);

    page.resolve({ recognitions: [C, D, E], page: 2, pageSize: 3, totalCount: 5 });
    await moved;
    expect(series.canMove(1)).toBe(true);
  });
});
