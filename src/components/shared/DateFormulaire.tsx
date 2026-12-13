import { CalendarDays } from "lucide-react";

export function DateFormulaire({
  id,
  form,
  label,
  date,
  aujourdHui,
  modifier,
}: {
  id?: string;
  form: string;
  label: string;
  date: string;
  aujourdHui: string;
  modifier: (date: string) => void;
}) {
  return (
    <label className="relative flex min-h-9 items-center gap-1 text-xs font-medium text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
      <CalendarDays size={15} />
      {date === aujourdHui ? "Aujourd’hui" : date.split("-").reverse().join("/")}
      <input
        type="date"
        id={id}
        aria-label={label}
        form={form}
        required
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        value={date}
        onChange={(e) => modifier(e.target.value || aujourdHui)}
        onClick={(e) => {
          if (e.nativeEvent.isTrusted) e.currentTarget.showPicker?.();
        }}
      />
    </label>
  );
}
