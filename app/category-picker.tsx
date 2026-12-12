"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

const categories = [
  "Accountants",
  "Advertising agencies",
  "Architects",
  "Auto repair shops",
  "Bakeries",
  "Barbers",
  "Beauty salons",
  "Bookstores",
  "Boutiques",
  "Cafes",
  "Car dealerships",
  "Car rentals",
  "Caterers",
  "Cleaning services",
  "Clothing stores",
  "Coaching centers",
  "Construction companies",
  "Consultants",
  "Courier services",
  "Daycare centers",
  "Dental clinics",
  "Dermatologists",
  "Driving schools",
  "Electricians",
  "Electronics stores",
  "Event planners",
  "Fitness studios",
  "Florists",
  "Furniture stores",
  "Grocery stores",
  "Gyms",
  "Hair salons",
  "Hardware stores",
  "Hospitals",
  "Hotels",
  "Interior designers",
  "Jewelry stores",
  "Language schools",
  "Law firms",
  "Medical clinics",
  "Opticians",
  "Pet shops",
  "Pharmacies",
  "Photographers",
  "Physiotherapists",
  "Plumbers",
  "Preschools",
  "Private colleges",
  "Private schools",
  "Private universities",
  "Real estate agencies",
  "Restaurants",
  "Roofers",
  "Solar installers",
  "Spas",
  "Tailors",
  "Travel agencies",
  "Tutoring centers",
  "Veterinary clinics",
  "Wedding venues",
  "Yoga studios",
];

type Props = {
  value: string;
  onChange: (value: string) => void;
  required: boolean;
};
export function CategoryPicker(props: Props) {
  return (
    <SearchPicker
      {...props}
      id="category"
      label="Business category"
      placeholder="Select a category"
      searchLabel="Search categories"
      items={categories}
    />
  );
}
export function SearchPicker({
  value,
  onChange,
  required,
  id,
  label,
  items,
  placeholder,
  searchLabel,
  allowCustom = true,
  disabled = false,
  aliases = {},
  limit = 100,
}: Props & {
  id: string;
  label: string;
  items: string[];
  placeholder: string;
  searchLabel: string;
  allowCustom?: boolean;
  disabled?: boolean;
  aliases?: Record<string, string>;
  limit?: number;
}) {
  const [open, setOpen] = useState(false),
    [query, search] = useState(""),
    [index, highlight] = useState(0);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const term = query.trim().toLowerCase();
  const options = items.filter(
    (c) =>
      c.toLowerCase().includes(term) ||
      aliases[c]?.toLowerCase().split(" ").includes(term),
  );
  if (term)
    options.sort(
      (a, b) =>
        Number(b.toLowerCase().startsWith(term)) -
        Number(a.toLowerCase().startsWith(term)),
    );
  const custom =
    allowCustom && term && !options.some((c) => c.toLowerCase() === term)
      ? query.trim()
      : null;
  if (custom) options.push(custom);
  function show() {
    search("");
    highlight(Math.max(0, items.indexOf(value)));
    setOpen(true);
  }
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function choose(category: string) {
    onChange(category);
    close();
  }
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => {
    if (open)
      document
        .getElementById(id + "-option-" + index)
        ?.scrollIntoView({ block: "nearest" });
  }, [id, open, index, query]);
  return (
    <div
      ref={root}
      className="categoryPicker"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label id={id + "-label"} htmlFor={id + "-button"}>
        {label}
      </label>
      <button
        id={id + "-button"}
        disabled={disabled}
        className="pickerButton"
        type="button"
        ref={trigger}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? id + "-options" : undefined}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            show();
          }
        }}
      >
        <span className="truncate">{value || placeholder}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="categoryMenu">
          <div className="relative">
            <Search size={16} />
            <input
              autoFocus
              role="combobox"
              aria-label={searchLabel}
              aria-controls={id + "-options"}
              aria-expanded="true"
              aria-autocomplete="list"
              aria-activedescendant={
                options.length ? id + "-option-" + index : undefined
              }
              placeholder={searchLabel}
              autoComplete="off"
              maxLength={limit}
              value={query}
              onChange={(e) => {
                search(e.target.value);
                highlight(0);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Escape") {
                  e.preventDefault();
                  close();
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (options[index]) choose(options[index]);
                }
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  if (options.length)
                    highlight(
                      (index +
                        (e.key === "ArrowDown" ? 1 : -1) +
                        options.length) %
                        options.length,
                    );
                }
              }}
            />
          </div>
          <div
            id={id + "-options"}
            role="listbox"
            aria-labelledby={id + "-label"}
          >
            {!options.length && (
              <small className="p-2">
                {allowCustom ? "Type a city name" : "No matching countries"}
              </small>
            )}
            {options.map((c, i) => (
              <div
                key={c}
                id={id + "-option-" + i}
                role="option"
                aria-selected={value === c}
                data-active={index === i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(c)}
              >
                <span>{custom === c ? "Use “" + c + "”" : c}</span>
                {value === c && <Check size={16} />}
              </div>
            ))}
          </div>
          {!required && value && (
            <button
              type="button"
              className="ghost p-2 text-sm"
              onClick={() => choose("")}
            >
              {id === "category" ? "Clear category" : "Use entire country"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
