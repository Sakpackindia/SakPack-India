// An order that needs an online payment (full or advance) only counts once that
// money has arrived — until then the customer may still be on PayU's hosted
// page, or may have abandoned it. COD is real the moment it's placed.
// PostgREST `or` filter, shared by the admin order list and dashboard.
export const VISIBLE_ORDERS_FILTER = "payment_method.eq.COD,payment_status.in.(paid,partially_paid,refunded)";
