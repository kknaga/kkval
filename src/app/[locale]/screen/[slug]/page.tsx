import { notFound, permanentRedirect } from "next/navigation";
import { getScreenerRedirectTarget } from "@/lib/consolidated-redirects";
import { normalizeLocaleSlug } from "@/lib/i18n/locales";

export const dynamic = "force-dynamic";

export default async function ConsolidatedScreenerRedirectPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale) notFound();

  const target = getScreenerRedirectTarget(slug, locale);
  if (!target) {
    notFound();
  }

  permanentRedirect(target);
}
