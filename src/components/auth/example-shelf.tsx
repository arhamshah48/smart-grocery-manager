import { cn } from "@/lib/utilities/cn";

type Freshness = "fresh" | "soon" | "urgent";

interface Container {
  name: string;
  quantity: string;
  date: string;
  freshness: Freshness;
  /** Taller for more of it. */
  size: string;
}

const SHELVES: { place: string; containers: Container[] }[] = [
  {
    place: "Refrigerator",
    containers: [
      { name: "Milk", quantity: "0.5 L", date: "Tomorrow", freshness: "urgent", size: "h-24" },
      { name: "Milk", quantity: "2 L", date: "9 days", freshness: "fresh", size: "h-36" },
      { name: "Paneer", quantity: "400 g", date: "3 days", freshness: "soon", size: "h-24" },
    ],
  },
  {
    place: "Pantry",
    containers: [
      { name: "Basmati rice", quantity: "4 kg", date: "14 months", freshness: "fresh", size: "h-32" },
      { name: "Chickpeas", quantity: "796 mL", date: "2 years", freshness: "fresh", size: "h-24" },
      { name: "Bread", quantity: "6 slices", date: "2 days", freshness: "soon", size: "h-24" },
    ],
  },
];

const LABEL_COLOURS: Record<Freshness, string> = {
  fresh: "bg-accent text-accent-foreground",
  soon: "bg-soon-tint text-soon",
  urgent: "bg-urgent-tint text-urgent",
};

/** Shows the idea behind the app: every purchase stands on its own, with its own date. */
export function ExampleShelf() {
  return (
    <figure className="grid w-full max-w-md gap-10">
      {SHELVES.map(({ place, containers }, shelf) => (
        <div key={place}>
          <ul className="flex items-end gap-3 px-4" aria-label={`Example: ${place}`}>
            {containers.map(({ name, quantity, date, freshness, size }, index) => (
              <li
                key={index}
                style={{ animationDelay: `${shelf * 180 + index * 70 + 120}ms` }}
                className={cn(
                  "flex flex-1 animate-settle flex-col justify-end overflow-hidden rounded-t-container border border-b-0 border-border bg-card",
                  size,
                )}
              >
                <span className={cn("px-3 py-1 text-sm font-semibold figures", LABEL_COLOURS[freshness])}>
                  {date}
                </span>
                <span className="grid px-3 pt-2 pb-2.5 text-sm">
                  <span className="truncate font-medium">{name}</span>
                  <span className="text-muted-foreground figures">{quantity}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="h-1.5 rounded-xs bg-primary" />
          <p className="px-4 pt-2 text-sm text-muted-foreground">{place}</p>
        </div>
      ))}
      <figcaption className="px-4 text-base">
        An example kitchen. Each purchase keeps its own date, so the older milk gets used first.
      </figcaption>
    </figure>
  );
}
