// Curated Codenames word banks. Common, evocative nouns that lend themselves to
// one-word clues. 25 are sampled per game, so ~400 each keeps rematches fresh.
// Words with two meanings are the best ones: they make both clues and traps.

import type { Language } from "../../../shared/src/games.js";

const EN = [
  "AGENT", "AIR", "ALIEN", "ANGEL", "APPLE", "ARM", "BAND", "BANK", "BAR", "BEACH", "BEAR", "BED",
  "BELL", "BERLIN", "BLOCK", "BOARD", "BOLT", "BOND", "BOOM", "BOOT", "BOTTLE", "BOX", "BRIDGE",
  "BRUSH", "BUCK", "BUG", "BUTTON", "CALF", "CARD", "CAT", "CHAIR", "CHEST", "CHICK", "CIRCLE",
  "CLOAK", "CLUB", "CODE", "COLD", "COMET", "COTTON", "CROWN", "CYCLE", "DANCE", "DAY", "DECK",
  "DIAMOND", "DOCTOR", "DOG", "DRAGON", "DRESS", "DRILL", "DROP", "DUCK", "EAGLE", "EGYPT",
  "ENGINE", "EYE", "FALL", "FENCE", "FIELD", "FIGHTER", "FILE", "FIRE", "FISH", "FLUTE", "FOREST",
  "FORK", "GAME", "GAS", "GIANT", "GLASS", "GLOVE", "GOLD", "GRACE", "GREEN", "GROUND", "HAM",
  "HAND", "HAWK", "HEAD", "HEART", "HORN", "HORSE", "ICE", "IRON", "IVORY", "JACK", "JAM", "JET",
  "KING", "KNIGHT", "LAB", "LAP", "LASER", "LEAD", "LEMON", "LIGHT", "LINK", "LION", "LOCK",
  "LONDON", "LUCK", "MAIL", "MAPLE", "MARBLE", "MASS", "MATCH", "MINE", "MINT", "MISS", "MOON",
  "MOUSE", "NAIL", "NEEDLE", "NIGHT", "NINJA", "NOTE", "NURSE", "OCEAN", "OIL", "ANCHOR", "ANT",
  "ARROW", "ATLANTIS", "AUSTRALIA", "AXE", "BAKER", "BALL", "BALLOON", "BANANA", "BARK", "BAT",
  "BATTERY", "BEAN", "BEAT", "BEE", "BEIJING", "BELT", "BENCH", "BILL", "BIRD", "BLADE", "BLIND",
  "BOMB", "BOOK", "BOW", "BOWL", "BRAIN", "BREAD", "BRICK", "BRIDE", "BUBBLE", "BUFFALO", "BULB",
  "BUS", "BUTTER", "CABLE", "CAKE", "CAMP", "CANADA", "CANDLE", "CAP", "CAPITAL", "CAR", "CASINO",
  "CAST", "CASTLE", "CELL", "CENTER", "CHAIN", "CHANGE", "CHARGE", "CHECK", "CHEESE", "CHEF",
  "CHINA", "CHIP", "CHOCOLATE", "CHURCH", "CLIFF", "CLOCK", "CLOUD", "CLOWN", "COACH", "COAST",
  "COFFEE", "CONCERT", "COOK", "COPPER", "CORNER", "COUNTRY", "COURT", "COVER", "COWBOY", "CRAB",
  "CRANE", "CRASH", "CRICKET", "CROSS", "CRYSTAL", "DATE", "DEATH", "DESERT", "DIET", "DINOSAUR",
  "DISEASE", "DOOR", "DRAFT", "DREAM", "DRUM", "DWARF", "EARTH", "EGG", "ELEPHANT", "EMAIL",
  "EUROPE", "FACE", "FAIR", "FAN", "FEATHER", "FESTIVAL", "FIGURE", "FILM", "FLOOD", "FLOOR",
  "FLY", "FOOT", "FORCE", "FOX", "FRANCE", "FROG", "GENIE", "GENIUS", "GERMANY", "GHOST", "GOAT",
  "GRANDMA", "GRASS", "GREECE", "GUITAR", "GUN", "HAIR", "HAMMER", "HAT", "HELICOPTER", "HERO",
  "HOLE", "HOLLYWOOD", "HONEY", "HOOD", "HOOK", "HOSPITAL", "HOTEL", "ISLAND", "JELLY", "JUDGE",
  "JUNGLE", "JUPITER", "KANGAROO", "KARAOKE", "KETCHUP", "KEY", "KID", "KITE", "KIWI", "LADDER",
  "LAWYER", "LEAF", "LEMONADE", "LETTER", "LIBRARY", "LINE", "LITTER", "LOVE", "MAGIC", "MAMMOTH",
  "MARCH", "MASK", "MEDAL", "MEMORY", "MERCURY", "MERMAID", "MEXICO", "MICROSCOPE", "MILLIONAIRE",
  "MIRROR", "MODEL", "MOLE", "MONKEY", "MOUNT", "MOUTH", "MUG", "MUMMY", "MUSTARD", "NAPOLEON",
  "NET", "NOVEL", "NUT", "OCTOPUS", "OPERA", "ORANGE", "ORGAN", "PALM", "PAN", "PANTS", "PAPER",
  "PARACHUTE", "PARK", "PART", "PASS", "PASTE", "PENGUIN", "PHOENIX", "PIANO", "PIE", "PILOT",
  "PIN", "PIPE", "PIRATE", "PISTOL", "PIT", "PITCH", "PIZZA", "PLANE", "PLASTIC", "PLATE", "PLAY",
  "PLOT", "POINT", "POISON", "POLE", "POLICE", "POOL", "PORT", "POST", "POUND", "PRESS",
  "PRINCESS", "PRISON", "PUMPKIN", "PUPIL", "PYRAMID", "QUEEN", "RABBIT", "RACKET", "RADAR",
  "RAY", "REVOLUTION", "RING", "ROBIN", "ROBOT", "ROCK", "ROME", "ROOT", "ROSE", "ROULETTE",
  "ROUND", "ROW", "RULER", "RUSSIA", "SALT", "SATELLITE", "SATURN", "SCALE", "SCHOOL",
  "SCIENTIST", "SCORPION", "SCREEN", "SEAL", "SERVER", "SHADOW", "SHAKESPEARE", "SHARK", "SHIP",
  "SHOE", "SHOP", "SHOT", "SINK", "SKYSCRAPER", "SLIP", "SMUGGLER", "SNAKE", "SNOW", "SNOWMAN",
  "SOCK", "SOLDIER", "SOUL", "SOUND", "SPACE", "SPELL", "SPIDER", "SPIKE", "SPINE", "SPOT",
  "SPRING", "SPY", "SQUARE", "STADIUM", "STAFF", "STAR", "STATE", "STICK", "STOCK", "STRAW",
  "STREAM", "STRIKE", "STRING", "SUB", "SUIT", "SUPERHERO", "SWING", "SWITCH", "TABLE", "TABLET",
  "TAG", "TAIL", "TAP", "TATTOO", "TEACHER", "TELESCOPE", "TEMPLE", "THEATER", "THIEF", "THUMB",
  "TICK", "TIE", "TIME", "TITANIC", "TOKYO", "TOOTH", "TORCH", "TOWER", "TRACK", "TRAIN",
  "TRIANGLE", "TRIP", "TRUNK", "TUBE", "UNDERTAKER", "UNICORN", "VACUUM", "VAMPIRE", "VAN", "VET",
  "VIKING", "VIRUS", "WALL", "WAR", "WASHER", "WATCH", "WATER", "WAVE", "WEB", "WELL", "WHALE",
  "WHIP", "WIND", "WITCH", "WIZARD", "WORM", "YARD", "ZOMBIE",
];

const FR = [
  "AGENT", "AIGLE", "AILE", "ALARME", "AMOUR", "ANGE", "ANNEAU", "ARBRE", "ARC", "ARGENT", "ARME",
  "AVION", "BALLE", "BANC", "BANQUE", "BARRE", "BEC", "BLOC", "BOIS", "BOMBE", "BOTTE", "BOUCHE",
  "BOUTON", "BRAS", "BROSSE", "BUREAU", "CADRE", "CANARD", "CARTE", "CASTOR", "CERCLE", "CHAÎNE",
  "CHAISE", "CHAMP", "CHARME", "CHAT", "CHEVAL", "CIEL", "CIRQUE", "CLÉ", "CLUB", "CŒUR", "COIN",
  "COL", "CORDE", "CORNE", "COULEUR", "COURSE", "CRABE", "CRÂNE", "DAME", "DENT", "DOCTEUR",
  "DRAGON", "EAU", "ÉCOLE", "ÉCRAN", "ÉGLISE", "ENCRE", "ENFER", "ÉPÉE", "ÉTOILE", "FÉE", "FER",
  "FEU", "FEUILLE", "FIL", "FLÈCHE", "FLEUR", "FLÛTE", "FORCE", "FORÊT", "FORME", "FOUR", "FRUIT",
  "GANT", "GAZ", "GÉANT", "GLACE", "GOMME", "GRAIN", "GRUE", "GUERRE", "HÔTEL", "HUILE", "ÎLE",
  "JARDIN", "JEU", "LAC", "LAIT", "LAME", "LAMPE", "LANCE", "LETTRE", "LIGNE", "LION", "LIT",
  "LIVRE", "LOUP", "LUNE", "MAIN", "MARS", "MASQUE", "MENU", "MER", "MINE", "MONTRE", "MOT",
  "MOUCHE", "MUR", "NOTE", "NUIT", "ŒIL", "OISEAU", "OMBRE", "ONDE", "OR", "OURS", "PAGE",
  "PIANO", "ABEILLE", "ACCORDÉON", "AIGUILLE", "AIMANT", "ALIEN", "ALPES", "AMPOULE", "ANCRE",
  "ANGLETERRE", "APPAREIL", "ARAIGNÉE", "ARBITRE", "ASTÉRIX", "ATLANTIDE", "AUTRUCHE", "AVOCAT",
  "BALAI", "BALANCE", "BALEINE", "BANANE", "BANDE", "BAR", "BARBE", "BASE", "BATTERIE", "BÉBÉ",
  "BERLIN", "BIÈRE", "BŒUF", "BOÎTE", "BOUCHON", "BOUGIE", "BOULE", "BOULET", "BOURSE",
  "BOUTEILLE", "BRETAGNE", "BRIQUE", "BULLE", "BUT", "CABINE", "CAFARD", "CAFÉ", "CAISSE",
  "CANON", "CAPITALE", "CARREAU", "CARTON", "CASINO", "CASQUE", "CELLULE", "CENDRE", "CENTRE",
  "CERVEAU", "CHAMPAGNE", "CHAMPIGNON", "CHAPEAU", "CHARBON", "CHARGE", "CHASSE", "CHÂTEAU",
  "CHAUSSURE", "CHEF", "CHEMISE", "CHIEN", "CHINE", "CHOCOLAT", "CHUTE", "CIRCUIT", "CITROUILLE",
  "CLASSE", "CLOCHE", "CLOU", "CLOWN", "CODE", "COLLE", "COLONNE", "COMÈTE", "COMMERCE",
  "CONSEIL", "COQ", "COQUILLE", "COSTUME", "COUPE", "COURANT", "COURONNE", "COUTEAU",
  "COUVERTURE", "CRITIQUE", "CROCHET", "CROIX", "CUISINE", "CYCLE", "DÉ", "DÉSERT", "DIAMANT",
  "DINOSAURE", "DROIT", "ÉCHELLE", "ÉCLAIR", "ÉGYPTE", "ÉLÉPHANT", "ÉPICE", "ÉQUIPE", "ESPACE",
  "ESPION", "ESPRIT", "ESSENCE", "EUROPE", "FACTEUR", "FANTÔME", "FARCE", "FAUX", "FERME",
  "FESTIVAL", "FIGURE", "FILET", "FILM", "FLOTTE", "FOIE", "FONTAINE", "FOOT", "FOSSE", "FRAISE",
  "FRANÇAIS", "FROMAGE", "FUSÉE", "FUSIL", "GARDE", "GÂTEAU", "GÉNIE", "GORGE", "GOUTTE",
  "GRANDE-MÈRE", "GRÈCE", "GRENADE", "GRENOUILLE", "GRIFFE", "GUIDE", "GUITARE", "HÉLICOPTÈRE",
  "HÉROS", "HIMALAYA", "HOLLYWOOD", "HÔPITAL", "IMPRIMANTE", "INDIEN", "JET", "JOURNAL", "JUGE",
  "JUNGLE", "JUPITER", "KANGOUROU", "KARAOKÉ", "KEBAB", "KIWI", "LANGUE", "LAPIN", "LARME",
  "LASER", "LENTILLE", "LICORNE", "LIEN", "LIMACE", "LONDRES", "LOTERIE", "LUMIÈRE", "LUNETTES",
  "LUTIN", "MACHINE", "MAGICIEN", "MAILLOT", "MAÎTRESSE", "MANCHE", "MANÈGE", "MANNEQUIN",
  "MARCHE", "MARIAGE", "MARIN", "MARRON", "MARTEAU", "MÉMOIRE", "MÉTÉO", "MEUBLE", "MICRO",
  "MIEL", "MILLIONNAIRE", "MIROIR", "MODE", "MOLIÈRE", "MOMIE", "MONOPOLE", "MONTAGNE", "MOTO",
  "MOULE", "MOUSSE", "MOUSTACHE", "MOUTARDE", "NAIN", "NAPOLÉON", "NEIGE", "NINJA", "NŒUD",
  "NOËL", "NOYAU", "NUMÉRO", "OPÉRA", "OPÉRATION", "ORANGE", "ORCHESTRE", "ORDRE", "OREILLE",
  "ORGANE", "PAILLE", "PALME", "PANTALON", "PAPIER", "PAPILLON", "PARACHUTE", "PARFUM", "PARIS",
  "PASSE", "PATRON", "PÊCHE", "PEINTURE", "PENDULE", "PERLE", "PHARE", "PIÈCE", "PIED", "PIEUVRE",
  "PIGEON", "PILE", "PILOTE", "PINGOUIN", "PIRATE", "PISCINE", "PISTE", "PIZZA", "PLACE", "PLAGE",
  "PLANCHE", "PLANTE", "PLAT", "PLATEAU", "PLUME", "POÊLE", "POINT", "POISON", "POISSON",
  "POLICE", "POMME", "POMPE", "PONT", "PORT", "PORTABLE", "POSTE", "POUCE", "POULE", "PRINCE",
  "PRINTEMPS", "PRISE", "PRISON", "PRIX", "QUARTIER", "QUEUE", "RADAR", "RAIE", "RAISIN", "RAYON",
  "RÉGIME", "REINE", "REQUIN", "RÉSEAU", "RESTAURANT", "RÉVOLUTION", "RHUME", "ROBE", "ROBOT",
  "ROCK", "ROI", "ROSE", "ROUE", "ROULETTE", "ROUX", "RUBAN", "RUSSIE", "SABLE", "SAC", "SAPIN",
  "SARDINE", "SATELLITE", "SAUCE", "SCÈNE", "SCIE", "SEL", "SÉRIE", "SERPENT", "SERVEUR", "SIÈGE",
  "SIRÈNE", "SOLDAT", "SOLEIL", "SOMMET", "SORCIÈRE", "SOURIS", "SQUELETTE", "STADE", "STATUE",
  "SUÈDE", "SUPER-HÉROS", "TABLE", "TABLEAU", "TACHE", "TAMBOUR", "TASSE", "TATOUAGE", "TAUPE",
  "TEMPLE", "TEMPS", "TÉNOR", "TERRE", "TÊTE", "THÉ", "THÉÂTRE", "TIMBRE", "TITANIC", "TOILE",
  "TOKYO", "TOMATE", "TOUR", "TRAIN", "TRÉSOR", "TRIANGLE", "TRÔNE", "TROU", "TROUPE", "TUBE",
  "TUILE", "TUNNEL", "VACHE", "VAGUE", "VAISSEAU", "VAMPIRE", "VEINE", "VENT", "VER", "VERRE",
  "VERS", "VIN", "VIOLON", "VIRUS", "VISAGE", "VOILE", "VOITURE", "VOL", "VOLEUR", "VOLUME",
  "ZÈBRE", "ZÉRO", "ZOMBIE",
];

const BANKS: Record<Language, string[]> = { en: EN, fr: FR };

/** Pick 25 distinct words for a board. A host-supplied list with at least 25
 *  words takes over; otherwise the built-in bank for the language is used. */
export function pickCodenamesWords(language: Language, custom?: string[]): string[] {
  const source = custom && custom.length >= 25 ? custom : BANKS[language];
  const pool = [...source];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 25);
}

/** The raw banks, for content checks in tests. */
export const codenamesBank = (language: Language): readonly string[] => BANKS[language];
