import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function ProfileSearch({ onSubmit, isBusy, size = "default", className, placeholder, buttonLabel = "Look up", label }) {
  const [value, setValue] = useState("");
  const large = size === "large";
  const inputId = useId();

  const handleSubmit = (event) => {
    event.preventDefault();
    if (value.trim()) onSubmit(value.trim());
  };

  return (
    <form onSubmit={handleSubmit} className={cn("flex w-full flex-wrap gap-2", className)} role="search">
      <label htmlFor={inputId} className={label ? "w-full text-[13px] font-medium text-dim" : "sr-only"}>
        {label ?? "Steam profile"}
      </label>
      <Input
        id={inputId}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder ?? (large ? "Profile link, custom URL name, or SteamID64" : "Look up another profile")}
        autoComplete="off"
        spellCheck={false}
        className={cn("min-w-0 flex-1", large ? "h-12 text-base" : "h-11 text-base fine:h-9 sm:text-sm")}
      />
      <Button type="submit" disabled={isBusy || !value.trim()} size={large ? "default" : "sm"} className={large ? "h-12 px-6" : "h-11 fine:h-9"}>
        {isBusy ? "Looking up…" : buttonLabel}
      </Button>
    </form>
  );
}
