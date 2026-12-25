/**
 * Which flag flies over each squad of a firefight. Riflemen carry their country's flag; other squads carry the colors of
 * their arm where the army had them: American guidons, the German arm-of-service colors, the Royal Tank Regiment's brown,
 * red and green. German flags of the Second World War show the bar cross painted on their vehicles instead of the party's flag.
 */
import type { Company, UnitKind } from "../../data/companies";
import { FLAGS as F } from "./book/nations";
import { bands, flag, star, type Flag } from "./flag";

type Set = { rifle: Flag } & Partial<Record<UnitKind, Flag>>;
/** Squads that serve a gun share a flag. */
const gunners = (f: Flag) => ({ mortar: f, gun: f });
const american: Set = { rifle: F.us, mg: F.usInfantry, ...gunners(F.usGuns), engineer: F.usEngineers, scout: F.usCavalry, sniper: F.usInfantry, tank: F.usArmor, car: F.usCavalry, carrier: F.usInfantry };
const british: Set = { rifle: F.britain, ...gunners(F.britishGuns), engineer: F.britishEngineers, tank: F.britishTanks, car: F.britishTanks };
const german = (rifle: Flag): Set => ({ rifle, ...gunners(F.germanGuns), engineer: F.germanEngineers, scout: F.germanScouts, car: F.germanScouts, tank: F.germanTanks });
const soviet: Set = { rifle: F.soviet, ...gunners(F.sovietGuns), tank: F.sovietTanks, car: F.sovietTanks, carrier: F.redArmyDay, engineer: F.redArmyDay, scout: F.redArmyDay, sniper: F.redArmyDay };
const plain = (rifle: Flag): Set => ({ rifle });

function setFor(c: Company): Set {
  const great = c.war === "World War I";
  switch (c.nation) {
    case "United States": return c.branch === "Marines" ? { ...american, rifle: F.us, hq: F.marines, mg: F.marines, scout: F.marines, sniper: F.marines, engineer: F.marines, ...gunners(F.marines), carrier: F.marines } : american;
    case "Britain": return british;
    case "France": return { rifle: F.france, ...gunners(F.frenchGuns), tank: F.frenchTanks, car: F.frenchTanks };
    case "Germany": return great ? { rifle: F.imperialGermany, hq: F.germanWar1918, engineer: F.germanStorm1918, tank: F.germanStorm1918 } : german(c.branch === "Panzergrenadiers" ? F.germanGrenadiers : F.germanInfantry);
    case "Soviet Union": return soviet;
    case "Russia": return plain(F.russia);
    case "Italy": return plain(F.italy);
    case "Japan": return { rifle: F.japanWar, ...gunners(F.japan), mg: F.japan, tank: F.japan, engineer: F.japan, sniper: F.japan, scout: F.japan };
    case "China": return plain(F.china);
    case "North Korea": return plain(F.northKorea);
    case "North Vietnam": return plain(F.northVietnam);
    case "Viet Cong": return plain(F.vietCong);
    case "Mujahideen": return plain(F.afghan);
    case "Iraq": case "Iraqi insurgents": return plain(F.iraq);
    // An army added later gets a made-up flag in the colors of its uniform.
    default: return plain(flag("flag", "spear", bands(c.look.helmet, "#f4f1e8", c.look.cloth), star("#b81f2d", 0.5, 0.5, 0.2)));
  }
}
const sets = new Map<Company, Set>();
export function flagOfSquad(c: Company, kind: UnitKind): Flag {
  const set = sets.get(c) ?? setFor(c);
  sets.set(c, set);
  return set[kind] ?? set.rifle;
}
