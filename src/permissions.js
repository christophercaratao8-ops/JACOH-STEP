export const sections = {
  owner: [
    "dashboard",
    "store-settings",
    "products",
    "customers",
    "sales",
    "orders",
    "inventory",
    "reports",
    "users",
    "feedback",
    "activity",
    "profile",
  ],
  staff: ["dashboard", "sales", "orders", "products", "inventory", "profile"],
  customer: [
    "shop",
    "product",
    "cart",
    "checkout",
    "success",
    "orders",
    "dashboard",
    "inquiries",
    "notifications",
    "profile",
  ],
}

export const can = (role, section) => !!sections[role]?.includes(section)
