import { redirect } from "next/navigation";

/**
 * Superseded by the Playground, which exposes the same retrieval
 * parameters with the full pipeline. Kept as a redirect so old links
 * and muscle memory keep working.
 */
export default function TestRetrievalPage() {
  redirect("/admin/playground");
}
