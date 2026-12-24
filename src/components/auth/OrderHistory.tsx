import { type Order, useUserOrders } from '../../hooks/useUserOrders';

const statusLabels: Record<Order['status'], string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  delivered: 'Delivered'
};

const formatOrderDate = (createdAt: Order['created_at']): string => {
  const date = createdAt instanceof Date ? createdAt : createdAt.toDate();
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

const orderTotal = (order: Order): number =>
  order.items.reduce((total, item) => total + item.price * item.amount, 0);

interface OrderHistoryProps {
  userId: string;
}

export default function OrderHistory({ userId }: OrderHistoryProps) {
  const { orders, loading, error } = useUserOrders(userId);

  let content;
  if (loading) {
    content = <p className="text-text/60 text-sm" role="status">Loading your orders...</p>;
  } else if (error) {
    content = <p className="text-danger text-sm" role="alert">{error}</p>;
  } else if (orders.length === 0) {
    content = <p className="text-text/60 text-sm">You haven't placed any orders yet.</p>;
  } else {
    content = (
      <ul className="space-y-3 max-h-72 overflow-y-auto custom-scrollbar">
        {orders.map((order) => (
          <li key={order.id} className="p-4 rounded-lg border border-border/60 bg-bg-light/20">
            <div className="flex justify-between gap-4 text-sm text-text/60">
              <span>{formatOrderDate(order.created_at)}</span>
              <span>{statusLabels[order.status]}</span>
            </div>
            <ul className="mt-2 text-text">
              {order.items.map((item) => (
                <li key={item.id}>{item.amount} × {item.name}</li>
              ))}
            </ul>
            <p className="mt-2 font-bold text-primary">${orderTotal(order).toFixed(2)}</p>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section aria-labelledby="order-history-heading" className="space-y-3">
      <h3 id="order-history-heading" className="text-lg font-bold text-text">Your orders</h3>
      {content}
    </section>
  );
}
