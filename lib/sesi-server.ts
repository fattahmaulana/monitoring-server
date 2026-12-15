import "server-only";
import { cookies } from "next/headers";
import { COOKIE_SESI, tokenValid } from "@/lib/sesi";

export async function sesiValid() {
  return tokenValid((await cookies()).get(COOKIE_SESI)?.value);
}
