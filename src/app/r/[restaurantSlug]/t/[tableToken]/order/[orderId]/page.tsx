import { OrderView } from "@/demo/views";

export default async function CustomerOrderPage({
  params,
}: {
  params: Promise<{ restaurantSlug: string; tableToken: string; orderId: string }>;
}) {
  const { restaurantSlug, tableToken, orderId } = await params;
  return <OrderView slug={restaurantSlug} token={tableToken} orderId={orderId} />;
}
