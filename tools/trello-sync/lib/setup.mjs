// setup-board: create the configured lists and labels that are missing on the board.
// Never renames, moves, archives or deletes anything; matching is by trimmed,
// case-insensitive name, so running it twice creates nothing the second time.
// A new list is added at the bottom, or, when its config names `after`, right after that
// list (a position between it and the next list): existing lists keep their positions.

/**
 * Trello position for a new list placed right after `afterName`: halfway between that list
 * and the next open list, or past it when it is last. "bottom" when the list is not on the
 * board or positions are not numbers.
 */
export function positionAfter(lists, afterName) {
  const open = (lists ?? []).filter((l) => !l.closed && Number.isFinite(l.pos)).sort((a, b) => a.pos - b.pos);
  const i = open.findIndex((l) => l.name.trim().toLowerCase() === String(afterName ?? "").trim().toLowerCase());
  if (i === -1) return "bottom";
  const next = open[i + 1];
  return next ? (open[i].pos + next.pos) / 2 : open[i].pos + 16384;
}

export async function setupBoard({ board, config, trello, apply, log }) {
  const results = [];
  const note = (entry) => {
    results.push(entry);
    log(entry);
  };
  const listNames = new Set((board.lists ?? []).filter((l) => !l.closed).map((l) => l.name.trim().toLowerCase()));
  for (const [name, spec] of Object.entries(config.lists)) {
    if (listNames.has(name.trim().toLowerCase())) continue;
    if (!spec.create) {
      note({ action: "skip", id: `list:${name}`, detail: `list "${name}" (role ${spec.role}) is missing but has "create": false` });
      continue;
    }
    const pos = spec.after ? positionAfter(board.lists, spec.after) : "bottom";
    if (apply) {
      const created = await trello.createList(board.id, name, pos);
      board.lists = [...(board.lists ?? []), created ?? { id: `new-${name}`, name, pos }];
    } else {
      // Dry run: remember the planned position, so a later list placed after this one is right.
      board.lists = [...(board.lists ?? []), { id: `planned-${name}`, name, pos: typeof pos === "number" ? pos : Infinity, closed: false }];
    }
    const where = pos === "bottom" ? (spec.after ? ` at the bottom ("${spec.after}" is not on the board)` : "") : ` after "${spec.after}"`;
    note({ ts: new Date().toISOString(), action: "trello.list.create", id: `list:${name}`, dryRun: !apply, detail: `create list "${name}" (role ${spec.role})${where}` });
    listNames.add(name.trim().toLowerCase());
  }
  const labelNames = new Set((board.labels ?? []).filter((l) => l.name).map((l) => l.name.trim().toLowerCase()));
  const wanted = [
    ...Object.entries(config.labels).map(([name, spec]) => ({ name, color: spec.color })),
    { name: config.linkedLabel.name, color: config.linkedLabel.color },
  ];
  for (const { name, color } of wanted) {
    if (labelNames.has(name.trim().toLowerCase())) continue;
    if (apply) {
      const created = await trello.createLabel(board.id, name, color);
      board.labels = [...(board.labels ?? []), created ?? { id: `new-${name}`, name, color }];
    }
    note({ ts: new Date().toISOString(), action: "trello.label.create", id: `label:${name}`, dryRun: !apply, detail: `create label "${name}" (${color ?? "no color"})` });
    labelNames.add(name.trim().toLowerCase());
  }
  if (!results.length) log({ action: "noop", id: "setup-board", detail: "every configured list and label already exists" });
  return results;
}
