// One shared rule for "New": the 8 most recently added active products.
export const NEW_ARRIVALS_LIMIT = 8

export function getNewArrivals(products: any[] = []) {
  return [...products]
    .filter((p) => p.status === "active")
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, NEW_ARRIVALS_LIMIT)
}

export function getNewArrivalIds(products: any[] = []) {
  return new Set(getNewArrivals(products).map((p) => p.id))
}
