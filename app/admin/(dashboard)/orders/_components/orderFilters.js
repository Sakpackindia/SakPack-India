// Search, filter and sort logic for the admin orders list.

export const DEFAULT_FILTERS = {
  query: "",
  status: "all",
  payment: "all",
  paymentStatus: "all",
  shipping: "all",
  date: "all",
  sort: "newest",
};

const DATE_RANGE_DAYS = { today: 1, week: 7, month: 30 };

function matchesQuery(order, query) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;

  const text = [
    order.order_number,
    order.profiles?.full_name,
    order.profiles?.email,
    order.guest_email,
    order.addresses?.full_name,
    order.addresses?.city,
    order.addresses?.state,
    order.addresses?.postal_code,
    order.tracking_number,
    order.shiprocket_order_id,
  ];
  if (text.some((value) => String(value || "").toLowerCase().includes(needle))) return true;

  // Phone numbers match however they were typed ("+91 96341-43914").
  if (!/^[+\d\s-]+$/.test(needle)) return false;
  const digits = needle.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  return (
    digits.length >= 4 &&
    [order.profiles?.phone, order.addresses?.phone].some((phone) => String(phone || "").replace(/\D/g, "").includes(digits))
  );
}

function matchesShipping(order, shipping) {
  if (shipping === "all") return true;
  const booked = Boolean(order.shiprocket_order_id || order.tracking_number);
  if (shipping === "to_ship") return !booked && !["delivered", "cancelled"].includes(order.order_status);
  if (shipping === "awaiting_awb") return booked && !order.tracking_number;
  return Boolean(order.tracking_number);
}

export function filterOrders(orders, filters, now = new Date()) {
  const days = DATE_RANGE_DAYS[filters.date];
  let since = null;
  if (days) {
    since = new Date(now);
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (days - 1));
  }

  const result = orders.filter(
    (o) =>
      (filters.status === "all" || o.order_status === filters.status) &&
      (filters.payment === "all" || o.payment_method === filters.payment) &&
      (filters.paymentStatus === "all" || o.payment_status === filters.paymentStatus) &&
      matchesShipping(o, filters.shipping) &&
      (!since || new Date(o.created_at) >= since) &&
      matchesQuery(o, filters.query)
  );

  const time = (o) => new Date(o.created_at).getTime();
  const amount = (o) => Number(o.total_amount);
  const comparators = {
    newest: (a, b) => time(b) - time(a),
    oldest: (a, b) => time(a) - time(b),
    amount_high: (a, b) => amount(b) - amount(a),
    amount_low: (a, b) => amount(a) - amount(b),
  };
  return result.sort(comparators[filters.sort] || comparators.newest);
}
