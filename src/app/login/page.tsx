import { redirect } from "next/navigation";

// The demo has no login: "Sign out" brings visitors back to the demo hub.
export default function LoginPage() {
  redirect("/");
}
