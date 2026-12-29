import { useEffect } from "react";
import type { GameId } from "@shared";

/** The colour of the table for each game. Every value keeps ink text above 7:1
 *  and secondary text above 4.5:1 - check contrast before changing one. */
export const TABLE: Record<GameId | "home", string> = {
  home: "#7eddc6",
  bombparty: "#ff8f66",
  petitbac: "#a9cbff",
  sixquiprend: "#f5b84b",
  codenames: "#b9c4d6",
  skyjo: "#7cc8f2",
  gartic: "#ffbfdb",
  devine9: "#ffe066",
  spyfall: "#a7b4ff",
  complots: "#d4a5f0",
  chateau: "#c3db77",
  loveletter: "#ff9eaa",
  uno: "#74cf9a",
  exploding: "#ffa552",
};

/** Paint the whole page (and the phone's status bar) with a table colour. */
export function useTable(id: GameId | "home") {
  useEffect(() => {
    const color = TABLE[id];
    document.documentElement.style.setProperty("--table", color);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  }, [id]);
}
