import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Pose 9 cartes en carré de 3×3 et marque le plus de points.",
    steps: [
      {
        icon: "📜",
        title: "Regarde la bonne ligne",
        text: "Il y a deux lignes de 3 cartes : Château et Village. Tu prends une carte dans la ligne où se trouve le Messager.",
      },
      {
        icon: "🗝️",
        title: "Utilise une clé",
        text: "C'est facultatif. Pour 1 clé, déplace le Messager vers l'autre ligne, ou remplace les 3 cartes de sa ligne. Tu peux recommencer tant que tu as des clés.",
      },
      {
        icon: "🪙",
        title: "Achète une carte",
        text: "Paie son prix en or. Trop chère ? Prends-la face cachée : tu gagnes 6 🪙 et 2 🗝️, mais elle n'a ni blason, ni effet, ni points.",
      },
      {
        icon: "🧩",
        title: "Pose-la à côté",
        text: "Colle-la à une de tes cartes, en haut, en bas, à gauche ou à droite. Ton carré ne dépasse jamais 3×3 et une carte posée ne bouge plus.",
      },
      {
        icon: "⚡",
        title: "Profite de l'effet",
        text: "L'effet ⚡ se déclenche tout de suite et compte la carte que tu viens de poser. Les points 🎯 sont comptés à la fin.",
      },
    ],
    refs: [
      {
        title: "Les six familles de blasons",
        items: [
          { icon: "👑", label: "Noble", text: "14 blasons au Château, 1 au Village." },
          { icon: "🙏", label: "Religieux", text: "12 au Château, 5 au Village." },
          { icon: "🪶", label: "Érudit", text: "11 au Château, 6 au Village." },
          { icon: "⚔️", label: "Militaire", text: "8 au Château, 10 au Village." },
          { icon: "🔨", label: "Artisan", text: "7 au Château, 11 au Village." },
          { icon: "🌾", label: "Paysan", text: "Aucun au Château, 20 au Village." },
        ],
      },
      {
        title: "Les symboles",
        items: [
          { icon: "🪙", label: "Or", text: "Paie les cartes. Tu commences avec 15. Il ne vaut pas de points, mais départage les égalités." },
          { icon: "🗝️", label: "Clé", text: "Tu commences avec 2. Chaque clé gardée vaut 1 point à la fin." },
          { icon: "🏷️", label: "Réduction", text: "Tes prochaines cartes coûtent 1 🪙 de moins, au Château, au Village ou aux deux. Les réductions s'ajoutent." },
          { icon: "👛", label: "Bourse", text: "Garde l'or gagné grâce aux effets de bourse. Chaque 🪙 dedans vaut 2 points, jusqu'à la limite de la carte." },
          { icon: "📜", label: "Carte Messager", text: "Quand tu l'achètes face visible, le Messager change de ligne." },
        ],
      },
      {
        title: "Les points 🎯",
        items: [
          { icon: "🛡️", label: "Blasons", text: "Des points selon tes blasons, tes groupes de blasons ou les familles qui te manquent." },
          { icon: "↔️", label: "Voisins", text: "Seules les cartes juste à côté comptent. Les diagonales ne comptent pas." },
          { icon: "📍", label: "Position", text: "Des points si la carte finit dans une ligne, une colonne ou un coin précis du carré." },
          { icon: "🚫", label: "Famille absente", text: "Un gros bonus si tu n'as aucun blason de la famille indiquée." },
          { icon: "🂠", label: "Cartes et prix", text: "Des points selon tes cartes Château, Village, face cachée ou d'un certain prix." },
        ],
      },
    ],
    end: "La partie s'arrête quand tout le monde a 9 cartes. Additionne les points des cartes et 1 point par clé. Le plus haut total gagne, et l'or départage.",
    tip: "Quand une carte laisse un choix, l'appli prend pour toi l'option qui rapporte le plus.",
  },
  en: {
    goal: "Place 9 cards in a 3×3 square and score the most points.",
    steps: [
      {
        icon: "📜",
        title: "Find the right row",
        text: "There are two rows of 3 cards: Château and Village. You take a card from the row where the Messenger stands.",
      },
      {
        icon: "🗝️",
        title: "Spend a key",
        text: "This is optional. For 1 key, move the Messenger to the other row, or replace the 3 cards in its row. You can do it again while you have keys.",
      },
      {
        icon: "🪙",
        title: "Buy a card",
        text: "Pay its price in gold. Too expensive? Take it face-down: you gain 6 🪙 and 2 🗝️, but it has no blason, no effect and no points.",
      },
      {
        icon: "🧩",
        title: "Place it alongside",
        text: "Attach it to one of your cards, above, below, left or right. Your square never grows past 3×3 and a placed card never moves.",
      },
      {
        icon: "⚡",
        title: "Enjoy the effect",
        text: "The ⚡ effect happens right away and counts the card you just placed. The 🎯 points are counted at the end.",
      },
    ],
    refs: [
      {
        title: "The six blason families",
        items: [
          { icon: "👑", label: "Noble", text: "14 blasons in the Château, 1 in the Village." },
          { icon: "🙏", label: "Religious", text: "12 in the Château, 5 in the Village." },
          { icon: "🪶", label: "Scholar", text: "11 in the Château, 6 in the Village." },
          { icon: "⚔️", label: "Military", text: "8 in the Château, 10 in the Village." },
          { icon: "🔨", label: "Artisan", text: "7 in the Château, 11 in the Village." },
          { icon: "🌾", label: "Peasant", text: "None in the Château, 20 in the Village." },
        ],
      },
      {
        title: "The symbols",
        items: [
          { icon: "🪙", label: "Gold", text: "Pays for cards. You start with 15. Worth no points, but it breaks ties." },
          { icon: "🗝️", label: "Key", text: "You start with 2. Each key you keep is worth 1 point at the end." },
          { icon: "🏷️", label: "Discount", text: "Your next cards cost 1 🪙 less, in the Château, the Village or both. Discounts add up." },
          { icon: "👛", label: "Purse", text: "Holds gold earned from purse effects. Each 🪙 inside is worth 2 points, up to the card's limit." },
          { icon: "📜", label: "Messenger card", text: "When you buy it face-up, the Messenger changes rows." },
        ],
      },
      {
        title: "The 🎯 points",
        items: [
          { icon: "🛡️", label: "Blasons", text: "Points for your blasons, your sets of blasons or the families you're missing." },
          { icon: "↔️", label: "Neighbours", text: "Only cards right next to it count. Diagonals don't." },
          { icon: "📍", label: "Position", text: "Points if the card ends up in a given row, column or corner of the square." },
          { icon: "🚫", label: "Missing family", text: "A big bonus if you have no blason of the family shown." },
          { icon: "🂠", label: "Cards and prices", text: "Points for your Château, Village or face-down cards, or cards of a certain price." },
        ],
      },
    ],
    end: "The game stops when everyone has 9 cards. Add the points on the cards and 1 point per key. The highest total wins, and gold breaks ties.",
    tip: "When a card offers a choice, the app takes the option that pays you the most.",
  },
};

export default rules;
