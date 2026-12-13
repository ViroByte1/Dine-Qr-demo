import { KitchenView } from "@/demo/views";

export default async function KitchenPage({ searchParams }: { searchParams: Promise<{ restaurantId?: string; as?: string }> }) {
  const { restaurantId, as } = await searchParams;
  return <KitchenView restaurantId={restaurantId} as={as} />;
}
