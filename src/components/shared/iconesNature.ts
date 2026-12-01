import type React from "react";
import {
  BedDouble,
  ClipboardList,
  Mic,
  Pill,
  Scissors,
  ShoppingBasket,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import type { CleNature } from "../../lib/natures";

/** L'icône de chaque nature : la même partout où l'on choisit son activité. */
export const ICONE_NATURE: Record<CleNature, React.ComponentType<{ className?: string }>> = {
  standard: Store,
  karaoke: Mic,
  pharmacie: Pill,
  restaurant: UtensilsCrossed,
  hotel: BedDouble,
  alimentation: ShoppingBasket,
  services: Scissors,
  inventaire: ClipboardList,
};
