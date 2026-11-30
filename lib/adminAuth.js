// Server-only admin check for server actions and server components. Actions can
// be POSTed to from outside /admin, so the middleware check is not enough:
// anything that uses the service-role client has to call this itself.
import { cookies } from "next/headers";
import { verifyAdminSessionToken, COOKIE_NAME } from "@/lib/adminSession";

export async function isAdmin() {
  const cookieStore = await cookies();
  return Boolean(await verifyAdminSessionToken(cookieStore.get(COOKIE_NAME)?.value));
}
