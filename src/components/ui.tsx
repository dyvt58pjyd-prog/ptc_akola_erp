import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import CountUp from "@/components/CountUp";
import { bilingual, getLocale, phrase } from "@/lib/i18n";

export async function PageHeader({
  kicker,
  title,
  description,
  actions,
}: {
  kicker?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  const locale = await getLocale();
  const heading = bilingual(locale, title);
  const translatedKicker = phrase(locale, kicker);
  const translatedDescription = phrase(locale, description);

  return (
    <div className="page-head">
      <div>
        {translatedKicker && <span className="kicker">{translatedKicker}</span>}
        <h1>{heading.primary}</h1>
        {locale === "mr" && heading.secondary && (
          <p className="head-alt" lang="en">
            {heading.secondary}
          </p>
        )}
        {translatedDescription && (
          <p className="muted small head-desc">{translatedDescription}</p>
        )}
      </div>
      {actions && <div className="inline">{actions}</div>}
    </div>
  );
}

export async function Stat({
  label,
  value,
  hint,
  tone = "navy",
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "navy" | "good" | "warn" | "bad";
  icon?: React.ReactNode;
}) {
  const locale = await getLocale();

  return (
    <div className={`stat tone-${tone}`} data-tilt>
      {icon && <span className="stat-icon">{icon}</span>}
      <div>
        <strong>{typeof value === "number" ? <CountUp value={value} /> : value}</strong>
        <span className="label">{phrase(locale, label)}</span>
        {hint && <span className="hint">{phrase(locale, hint)}</span>}
      </div>
    </div>
  );
}

export async function FilterBar({
  action,
  placeholder,
  value,
  selects,
  extra,
  exportRegister,
}: {
  action: string;
  placeholder: string;
  value?: string;
  selects?: { name: string; label: string; value?: string; options: { value: string; label: string }[] }[];
  /** Hidden fields the register needs, such as a date range. */
  extra?: { name: string; value?: string }[];
  /** When set, an "Export CSV" link mirrors the current filter. */
  exportRegister?: string;
}) {
  const locale = await getLocale();

  const exportHref = () => {
    const query = new URLSearchParams();
    if (value) query.set("q", value);
    for (const select of selects ?? []) if (select.value) query.set(select.name, select.value);
    for (const item of extra ?? []) if (item.value) query.set(item.name, item.value);
    const suffix = query.toString();
    return `/api/export/${exportRegister}${suffix ? `?${suffix}` : ""}`;
  };

  return (
    <form method="get" action={action} className="filter-bar">
      <div className="search">
        <Search size={14} />
        <input className="input" type="search" name="q" defaultValue={value} placeholder={placeholder} aria-label={placeholder} />
      </div>
      {selects?.map((select) => (
        <select key={select.name} name={select.name} defaultValue={select.value ?? ""} className="select">
          <option value="">{select.label}</option>
          {select.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ))}
      <button type="submit" className="btn btn-outline btn-sm">
        {locale === "mr" ? "लागू करा" : "Apply"}
      </button>
      <Link href={action} className="btn btn-outline btn-sm">
        {phrase(locale, "Reset")}
      </Link>
      {exportRegister && (
        <a href={exportHref()} className="btn btn-outline btn-sm" style={{ marginLeft: "auto" }}>
          <Download size={13} /> {locale === "mr" ? "CSV निर्यात" : "Export CSV"}
        </a>
      )}
    </form>
  );
}

export async function Pagination({
  basePath,
  page,
  pageSize,
  total,
  params,
}: {
  basePath: string;
  page: number;
  pageSize: number;
  total: number;
  params: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;

  const locale = await getLocale();

  const href = (target: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
    query.set("page", String(target));
    return `${basePath}?${query.toString()}`;
  };

  return (
    <div className="pagination">
      <span>
        {locale === "mr"
          ? `पृष्ठ ${page} / ${pages} · एकूण ${total} नोंदी`
          : `Page ${page} of ${pages} · ${total} records`}
      </span>
      <span className="inline">
        {page > 1 && (
          <Link href={href(page - 1)} className="btn btn-outline btn-sm">
            <ChevronLeft size={13} /> {phrase(locale, "Previous")}
          </Link>
        )}
        {page < pages && (
          <Link href={href(page + 1)} className="btn btn-outline btn-sm">
            {phrase(locale, "Next")} <ChevronRight size={13} />
          </Link>
        )}
      </span>
    </div>
  );
}

export function EmptyRow({ colSpan, message }: { colSpan: number; message: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="empty">
        {message}
      </td>
    </tr>
  );
}
