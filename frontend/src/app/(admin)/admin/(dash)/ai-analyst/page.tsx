import { redirect } from "next/navigation";

/** Old address of the AI analyst */
export default function AdminAiAnalystRedirect() {
  redirect("/admin/ai");
}
