import { observable } from "@legendapp/state";

/** Comments (and the opening post, by its negative id) being deleted. */
export const deleting$ = observable<Record<number, boolean>>({});
