// Opens every closed <details> around a node, so that a link can lead to it.
export function reveal(node) {
  for (let box = node.closest('details'); box; box = box.parentElement.closest('details')) box.open = true;
}
