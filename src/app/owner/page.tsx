import { OwnerView } from "@/demo/views";

export default async function OwnerPage({ searchParams }: { searchParams: Promise<{ restaurantId?: string; as?: string }> }) {
  const { restaurantId, as } = await searchParams;
  return <OwnerView restaurantId={restaurantId} as={as} />;
}
