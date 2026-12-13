import { MenuView } from "@/demo/views";

export default async function CustomerTablePage({ params }: { params: Promise<{ restaurantSlug: string; tableToken: string }> }) {
  const { restaurantSlug, tableToken } = await params;
  return <MenuView slug={restaurantSlug} token={tableToken} />;
}
