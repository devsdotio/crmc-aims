import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCachedProfile } from "@/server/shared/auth";

export default async function Home() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (!userId) {
    redirect("/sign-in");
  }

  let profileRole: string | undefined;
  try {
    const profile = await getCachedProfile(userId);
    profileRole = profile?.role;
  } catch (error) {
    console.error("Transient error querying profile on root redirect:", error);
  }

  if (profileRole === "borrower") {
    redirect("/borrower-db/dashboard");
  }

  if (profileRole === "superadmin") {
    redirect("/platform");
  }

  redirect("/dashboard");
}

