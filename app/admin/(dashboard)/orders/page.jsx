import { getAllOrdersAdmin } from "@/actions/admin/orders";
import OrdersList from "./_components/OrdersList";
import ShiprocketSync from "./_components/ShiprocketSync";

export const metadata = { title: "Orders" };

export default async function AdminOrdersPage() {
  const orders = await getAllOrdersAdmin();

  return (
    <div>
      {/* Header Panel */}
      <div className="mb-6 flex flex-col gap-4 border-b border-gold-400/20 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">
            Order <span className="font-semibold text-transparent bg-clip-text bg-gradient-to-r from-gold-600 via-gold-500 to-gold-700">Management</span>
          </h1>
          <p className="text-base text-ink/60 font-semibold mt-1">
            {orders.length} order{orders.length === 1 ? "" : "s"} placed so far.
          </p>
        </div>
        <ShiprocketSync />
      </div>

      <OrdersList orders={orders} />
    </div>
  );
}
