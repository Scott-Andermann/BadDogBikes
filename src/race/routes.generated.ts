// Written by scripts/import-route.py
import route0 from "../../assets/runtime/route-hairpin-hill/v1/layout.json"
import line0 from "../../assets/runtime/route-hairpin-hill/v1/racing-line.json"
import route1 from "../../assets/runtime/route-sizzle/v1/layout.json"
import line1 from "../../assets/runtime/route-sizzle/v1/racing-line.json"

export const routeLayouts = [route0, route1]
/** The road of each Route, by id. Points are in meters, north up. */
export const routeLines: Record<string, { closed: boolean; points: number[][] }> = {
  "route-hairpin-hill": line0,
  "route-sizzle": line1,
}
