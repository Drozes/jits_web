// setup-board: create the configured lists and labels that are missing on the board.
// Never renames, moves, archives or deletes anything; matching is by trimmed,
// case-insensitive name, so running it twice creates nothing the second time.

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
    if (apply) {
      const created = await trello.createList(board.id, name);
      board.lists = [...(board.lists ?? []), created ?? { id: `new-${name}`, name }];
    }
    note({ ts: new Date().toISOString(), action: "trello.list.create", id: `list:${name}`, dryRun: !apply, detail: `create list "${name}" (role ${spec.role})` });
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
