import { Check, ChevronDown, Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useTheme } from "@/hooks/useTheme";
import { THEMES } from "@/lib/themes";

export function ThemePicker({ compact = false, align = "end", className, trigger }) {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger ?? (
          <Button
            variant="ghost"
            size={compact ? "icon" : "sm"}
            aria-label="Choose a color theme"
            title="Choose a color theme"
            className={className}
          >
            <Palette className="h-4 w-4" aria-hidden="true" />
            {!compact && (
              <>
                Theme
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            )}
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-60">
        <DropdownMenuLabel>Choose a color theme</DropdownMenuLabel>
        {THEMES.map((option) => (
          <DropdownMenuItem
            key={option.id}
            role="menuitemradio"
            aria-checked={theme === option.id}
            onSelect={() => setTheme(option.id)}
            className="h-10"
          >
            <span className="flex h-4 w-10 shrink-0 overflow-hidden rounded border border-foreground/10" aria-hidden="true">
              {option.colors.map((color) => (
                <span key={color} className="h-full flex-1" style={{ backgroundColor: color }} />
              ))}
            </span>
            <span className="min-w-0 flex-1 truncate">{option.name}</span>
            {theme === option.id && <Check className="h-4 w-4 text-accent" aria-hidden="true" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
