/** `shop.orders.quote` -> `quote`. Special methods keep their class: `Cart.__init__`. */
export function shortName(key: string): string {
  const parts = key.split(".")
  const name = parts[parts.length - 1]
  return name.startsWith("__") && parts.length > 1
    ? `${parts[parts.length - 2]}.${name}`
    : name
}
