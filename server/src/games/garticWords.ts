// Drawable words for Gartic, split by difficulty. "easy" = simple concrete nouns,
// "medium" = trickier objects/scenes, "hard" = idioms & expressions. Each turn the
// drawer is offered two options (always with at least one easy) to pick from.

import type { GarticChoice, GarticDifficulty, Language } from "../../../shared/src/games.js";

const EN_EASY = [
  "apple", "banana", "house", "tree", "car", "dog", "cat", "fish", "sun", "moon", "star", "cloud", "rain",
  "snowman", "mountain", "river", "bridge", "boat", "plane", "train", "rocket", "robot", "ghost", "dragon",
  "dinosaur", "elephant", "giraffe", "lion", "tiger", "monkey", "penguin", "octopus", "butterfly", "bee",
  "spider", "snake", "frog", "turtle", "crab", "whale", "guitar", "piano", "drum", "trumpet", "book",
  "pencil", "scissors", "clock", "key", "lamp", "umbrella", "glasses", "hat", "shoe", "sock", "shirt",
  "crown", "ring", "camera", "phone", "computer", "television", "chair", "table", "bed", "door", "window",
  "ladder", "hammer", "saw", "knife", "fork", "spoon", "cup", "bottle", "pizza", "burger", "cake",
  "ice cream", "egg", "carrot", "mushroom", "flower", "cactus", "leaf", "anchor", "castle", "lighthouse",
  "windmill", "tent", "balloon", "kite", "snail", "ladybug", "rainbow", "volcano", "island", "pyramid",
  "skeleton", "heart", "sandwich", "cheese", "croissant", "sausage", "pineapple", "strawberry",
  "watermelon", "cherry", "lemon", "popcorn", "lollipop", "donut", "sushi", "taco", "beer", "coffee",
  "teapot", "candle", "broom", "toothbrush", "toilet", "bathtub", "mirror", "backpack", "suitcase",
  "bicycle", "scooter", "bus", "tractor", "truck", "traffic cone", "swimming pool", "beach", "desert",
  "fire", "lightning", "tornado", "planet", "alien", "pirate", "witch", "ninja", "clown", "baby", "king",
  "mummy", "vampire", "zombie", "angel", "skull", "bone", "hand", "foot", "nose", "ear", "tooth", "eye",
  "moustache", "beard", "pig", "cow", "horse", "sheep", "rabbit", "bear", "panda", "koala", "kangaroo",
  "camel", "shark", "dolphin", "jellyfish", "squirrel", "hedgehog", "owl", "duck", "swan", "flamingo",
  "bat", "mouse", "seahorse", "football", "tennis racket", "trophy", "medal", "sword", "bow and arrow",
  "parachute", "magnet", "light bulb", "battery", "envelope", "tie", "bikini", "pyjamas", "slippers",
  "mittens",
];

const EN_MEDIUM = [
  "compass", "hourglass", "treasure chest", "knight", "wizard", "mermaid", "unicorn", "scarecrow",
  "chandelier", "fountain", "submarine", "helicopter", "telescope", "microscope", "skateboard",
  "wheelchair", "trampoline", "fireworks", "waterfall", "igloo", "hot air balloon",
  "roller coaster", "vending machine", "lawn mower", "fire hydrant", "traffic light", "shopping cart",
  "vacuum cleaner", "lighthouse keeper", "grandfather clock", "message in a bottle", "haunted house",
  "shooting star", "pirate ship", "magic carpet", "crystal ball", "spinning top", "weather vane",
  "drawbridge", "totem pole", "sand castle", "jukebox", "typewriter", "gramophone", "guillotine",
  "merry-go-round", "ferris wheel", "diving board", "traffic jam", "karaoke", "selfie", "hangover",
  "sunburn", "hiccups", "alarm clock", "video call", "wifi", "charger", "power cut", "dance floor",
  "bouncer", "photo booth", "disco ball", "wedding", "honeymoon", "divorce", "blind date", "speed camera",
  "driving test", "parking ticket", "campfire", "sleeping bag", "flat tyre", "hitchhiker",
  "airport security", "jet lag", "ski lift", "snowball fight", "avalanche", "scuba diving",
  "bungee jumping", "yoga", "push-up", "sumo", "bodybuilder", "babysitter", "dentist", "plumber",
  "hairdresser", "magician", "spy", "burglar", "detective", "lawyer", "astronaut", "beekeeper",
  "firefighter", "zombie apocalypse", "alien abduction", "black hole", "time machine", "Bermuda Triangle",
  "Statue of Liberty", "Eiffel Tower", "Loch Ness Monster", "Trojan horse", "Titanic", "Big Ben",
  "barbecue", "fondue", "spaghetti", "food fight", "all-you-can-eat buffet", "food coma", "coffee machine",
  "washing machine", "bunk bed", "garden gnome", "mousetrap", "whoopee cushion", "voodoo doll",
  "fortune teller", "tattoo", "piercing", "mullet", "dreadlocks", "moon landing", "snake charmer",
  "tightrope walker", "queue", "earthquake", "crop circle", "treasure map", "escape room", "pillow fight",
  "hide and seek", "musical chairs", "tug of war", "arm wrestling",
];

const EN_HARD = [
  "raining cats and dogs", "piece of cake", "break a leg", "spill the beans", "cold feet", "couch potato",
  "bull in a china shop", "the early bird catches the worm", "barking up the wrong tree",
  "kill two birds with one stone", "let the cat out of the bag", "when pigs fly", "elephant in the room",
  "hit the nail on the head", "a storm in a teacup", "head in the clouds", "fish out of water",
  "the tip of the iceberg", "a wolf in sheep's clothing", "burning the midnight oil", "once in a blue moon",
  "the ball is in your court", "bite the bullet", "back to the drawing board", "a needle in a haystack",
  "walking on eggshells", "the world at your feet", "saved by the bell", "a leopard can't change its spots",
  "to cost an arm and a leg", "skeleton in the closet", "crocodile tears", "add fuel to the fire",
  "bring home the bacon", "the last straw", "a slap in the face", "under the weather", "on thin ice",
  "jump on the bandwagon", "throw in the towel", "butterflies in your stomach",
  "put all your eggs in one basket", "the grass is always greener", "cry over spilt milk",
  "stab in the back", "wear your heart on your sleeve", "walk the plank", "the black sheep",
  "sleep like a log", "have ants in your pants", "pull someone's leg", "monkey business", "kick the bucket",
  "a bird in the hand", "cat got your tongue", "wild goose chase", "money doesn't grow on trees",
  "love is blind", "time flies", "two left feet", "the walls have ears", "get cold feet", "eat your words",
  "hold your horses", "third wheel", "party animal", "night owl", "bookworm", "brain drain",
  "heart of gold",
];

const FR_EASY = [
  "pomme", "banane", "maison", "arbre", "voiture", "chien", "chat", "poisson", "soleil", "lune", "étoile",
  "nuage", "pluie", "bonhomme de neige", "montagne", "rivière", "pont", "bateau", "avion", "train", "fusée",
  "robot", "fantôme", "dragon", "dinosaure", "éléphant", "girafe", "lion", "tigre", "singe", "pingouin",
  "pieuvre", "papillon", "abeille", "araignée", "serpent", "grenouille", "tortue", "crabe", "baleine",
  "guitare", "piano", "tambour", "trompette", "livre", "crayon", "ciseaux", "horloge", "clé", "lampe",
  "parapluie", "lunettes", "chapeau", "chaussure", "chaussette", "chemise", "couronne", "bague",
  "appareil photo", "téléphone", "ordinateur", "télévision", "chaise", "table", "lit", "porte", "fenêtre",
  "échelle", "marteau", "scie", "couteau", "fourchette", "cuillère", "tasse", "bouteille", "pizza",
  "burger", "gâteau", "glace", "œuf", "carotte", "champignon", "fleur", "cactus", "feuille", "ancre",
  "château", "phare", "moulin", "tente", "ballon", "cerf-volant", "escargot", "coccinelle", "arc-en-ciel",
  "volcan", "île", "pyramide", "squelette", "cœur", "sandwich", "fromage", "croissant", "saucisse",
  "ananas", "fraise", "pastèque", "cerise", "citron", "pop-corn", "sucette", "baguette", "sushi", "frites",
  "bière", "café", "théière", "bougie", "balai", "brosse à dents", "toilettes", "baignoire", "miroir",
  "sac à dos", "valise", "vélo", "trottinette", "bus", "tracteur", "camion", "moto", "piscine", "plage",
  "désert", "feu", "éclair", "planète", "extraterrestre", "pirate", "sorcière", "ninja", "clown", "bébé",
  "roi", "momie", "vampire", "zombie", "ange", "crâne", "os", "main", "pied", "nez", "oreille", "dent",
  "œil", "moustache", "barbe", "cochon", "vache", "cheval", "mouton", "lapin", "ours", "panda", "koala",
  "kangourou", "chameau", "requin", "dauphin", "méduse", "écureuil", "hérisson", "hibou", "canard", "cygne",
  "flamant rose", "chauve-souris", "souris", "hippocampe", "ballon de foot", "raquette", "trophée",
  "médaille", "épée", "parachute", "aimant", "ampoule", "pile", "enveloppe", "cravate", "maillot de bain",
  "pyjama", "pantoufles", "moufles", "béret", "tour Eiffel", "menhir", "crêpe", "poubelle",
];

const FR_MEDIUM = [
  "boussole", "sablier", "coffre au trésor", "chevalier", "sorcier", "sirène", "licorne", "épouvantail",
  "lustre", "fontaine", "sous-marin", "hélicoptère", "télescope", "microscope", "skateboard",
  "fauteuil roulant", "trampoline", "feu d'artifice", "cascade", "tornade", "igloo", "montgolfière",
  "montagnes russes", "distributeur", "tondeuse", "bouche d'incendie", "feu de circulation", "caddie",
  "aspirateur", "horloge comtoise", "message dans une bouteille", "maison hantée", "étoile filante",
  "bateau pirate", "tapis volant", "boule de cristal", "toupie", "girouette", "pont-levis", "manège",
  "grande roue", "machine à écrire", "tourne-disque", "boîte à musique", "plongeoir", "moulin à vent",
  "chevalet", "lampadaire", "balançoire", "toboggan", "embouteillage", "karaoké", "selfie",
  "gueule de bois", "coup de soleil", "hoquet", "réveil", "appel en visio", "wifi", "chargeur",
  "panne de courant", "piste de danse", "videur", "photomaton", "boule à facettes", "mariage",
  "lune de miel", "divorce", "rendez-vous galant", "radar", "permis de conduire", "contravention",
  "feu de camp", "sac de couchage", "pneu crevé", "auto-stoppeur", "douane", "décalage horaire",
  "remonte-pente", "raclette", "fondue", "barbecue", "kebab", "apéro", "saucisson", "chasse d'eau",
  "machine à café", "machine à laver", "lit superposé", "nain de jardin", "piège à souris",
  "coussin péteur", "poupée vaudou", "voyante", "tatouage", "piercing", "coupe mulet", "bodybuilder",
  "baby-sitter", "dentiste", "plombier", "coiffeur", "magicien", "espion", "cambrioleur", "détective",
  "avocat", "astronaute", "apiculteur", "pompier", "sumo", "yoga", "pompes", "saut à l'élastique",
  "plongée sous-marine", "bataille de boules de neige", "avalanche", "tremblement de terre", "trou noir",
  "machine à remonter le temps", "statue de la Liberté", "monstre du Loch Ness", "cheval de Troie",
  "Titanic", "Astérix", "Père Noël", "galette des rois", "pétanque", "tour de France", "manifestation",
  "grève", "plage bondée", "colonie de vacances", "premier baiser", "file d'attente", "baby-foot",
  "chaises musicales", "cache-cache", "bataille d'oreillers", "bras de fer", "tir à la corde",
  "escape game", "carte au trésor", "charmeur de serpents", "funambule", "cracheur de feu",
  "buffet à volonté", "parapente", "canicule", "pique-nique", "déménagement", "meuble en kit",
];

const FR_HARD = [
  "poser un lapin", "avoir le cafard", "chercher midi à quatorze heures", "couper les cheveux en quatre",
  "donner sa langue au chat", "il pleut des cordes", "avoir un chat dans la gorge",
  "tomber dans les pommes", "mettre la charrue avant les bœufs", "casser les pieds",
  "la cerise sur le gâteau", "avoir une faim de loup", "quand les poules auront des dents",
  "se serrer la ceinture", "marcher sur des œufs", "avoir le bras long", "mettre son grain de sel",
  "tirer les vers du nez", "monter sur ses grands chevaux", "avoir la tête dans les nuages",
  "passer du coq à l'âne", "être au bout du rouleau", "ne pas y aller par quatre chemins",
  "avoir d'autres chats à fouetter", "jeter l'éponge", "appeler un chat un chat", "tourner autour du pot",
  "prendre ses jambes à son cou", "avoir la chair de poule", "découvrir le pot aux roses",
  "avoir un poil dans la main", "mettre les pieds dans le plat", "avoir les yeux plus gros que le ventre",
  "raconter des salades", "être dans la lune", "pleurer comme une madeleine", "avoir le cœur sur la main",
  "tenir la chandelle", "faire la grasse matinée", "manger les pissenlits par la racine",
  "avoir une araignée au plafond", "rouler une pelle", "se prendre un râteau",
  "prendre une veste", "avoir un petit vélo dans la tête", "être plein aux as",
  "arriver comme un cheveu sur la soupe", "dormir sur ses deux oreilles", "jeter l'argent par les fenêtres",
  "avoir deux mains gauches", "mener quelqu'un en bateau", "mettre de l'eau dans son vin",
  "noyer le poisson", "coûter un bras", "péter les plombs", "péter plus haut que son cul",
  "avoir le cul entre deux chaises", "une tempête dans un verre d'eau", "un coup de foudre",
  "une aiguille dans une botte de foin", "un éléphant dans un magasin de porcelaine",
  "être serrés comme des sardines", "myope comme une taupe", "faire l'autruche",
  "avoir des fourmis dans les jambes", "les murs ont des oreilles", "le mouton noir", "un chaud lapin",
  "une peau de vache", "la goutte d'eau qui fait déborder le vase", "chanter comme une casserole",
  "avoir la gueule de bois", "vendre la peau de l'ours", "tourner la page",
  "perdre la boule", "avoir un cœur de pierre",
];

interface Bank {
  easy: string[];
  medium: string[];
  hard: string[];
}

const BANKS: Record<Language, Bank> = {
  en: { easy: EN_EASY, medium: EN_MEDIUM, hard: EN_HARD },
  fr: { easy: FR_EASY, medium: FR_MEDIUM, hard: FR_HARD },
};

const pick = (pool: string[]): string => pool[Math.floor(Math.random() * pool.length)];

/** A single decorative word (used by the lobby board background). */
export function randomWord(language: Language): string {
  const bank = BANKS[language];
  return pick([...bank.easy, ...bank.medium]);
}

/** Pick a word that hasn't been offered yet; reuse only once the pool is spent. */
function pickFresh(pool: string[], used: ReadonlySet<string>): string {
  const fresh = pool.filter((w) => !used.has(w));
  return pick(fresh.length ? fresh : pool);
}

/** Two distinct options for the drawer to pick between - always with at least one
 *  easy word, the other drawn from the medium/hard pools to add spice & expressions.
 *  Words in `used` (already offered this game) are avoided. */
export function wordChoices(
  language: Language,
  used: ReadonlySet<string> = new Set()
): GarticChoice[] {
  const bank = BANKS[language];
  const easy: GarticChoice = { word: pickFresh(bank.easy, used), difficulty: "easy" };

  // The challenger leans toward expressions: ~55% hard, else medium.
  const hardish: GarticDifficulty = Math.random() < 0.55 ? "hard" : "medium";
  const challenger: GarticChoice = { word: pickFresh(bank[hardish], used), difficulty: hardish };

  // Randomize order so the easy option isn't always first.
  return Math.random() < 0.5 ? [easy, challenger] : [challenger, easy];
}

/** The raw banks, for content checks in tests. */
export const garticBank = (language: Language): Readonly<Bank> => BANKS[language];
