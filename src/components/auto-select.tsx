"use client";

/** A drop-down inside a search form that searches as soon as a choice is made (e.g. Topic in Curiosity). */
export function AutoSelect({ name, label, value, options }: { name: string; label: string; value: string; options: { value: string; label: string }[] }) {
  return (
    <select
      name={name}
      aria-label={label}
      defaultValue={value}
      onChange={(e) => e.target.form?.requestSubmit()}
      className={`h-11 max-w-56 shrink-0 rounded-full border px-4 text-sm outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-100 ${
        value ? "border-forest-600 bg-forest-50 text-forest-800" : "border-line bg-paper text-ink"
      }`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
