import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Termine la manche avec la grille de cartes la plus basse.",
    steps: [
      {
        icon: "🃏",
        title: "Retourne deux cartes",
        text: "Tu as 12 cartes cachées, en 3 lignes de 4. Retournes-en deux au choix. Le plus gros total commence. Aux manches suivantes, c'est celui qui a fermé la précédente.",
      },
      {
        icon: "👇",
        title: "Prends une carte",
        text: "À ton tour, prends la carte visible de la défausse, ou pioche une carte au hasard.",
      },
      {
        icon: "🔁",
        title: "Remplace ou défausse",
        text: "Une carte de la défausse remplace toujours une de tes cartes. Une carte piochée aussi, ou tu la défausses et tu retournes une carte cachée.",
      },
      {
        icon: "✨",
        title: "Fais sauter une colonne",
        text: "Trois cartes identiques visibles dans une colonne disparaissent. Elles ne comptent plus.",
      },
      {
        icon: "🏁",
        title: "Ferme la manche",
        text: "Dès que ta grille est toute visible, les autres jouent un dernier tour. Si tu n'es pas seul au plus bas, ton score est doublé (sauf s'il est négatif).",
      },
    ],
    refs: [
      {
        title: "Les 150 cartes",
        items: [
          { icon: "🟣", label: "-2", text: "5 cartes. La meilleure carte du jeu." },
          { icon: "🟣", label: "-1", text: "10 cartes. Fait baisser ton total." },
          { icon: "⚪", label: "0", text: "15 cartes. Ne coûte rien." },
          { icon: "🟢", label: "1 à 4", text: "10 cartes de chaque. À garder." },
          { icon: "🟡", label: "5 à 8", text: "10 cartes de chaque. À remplacer si tu peux." },
          { icon: "🔴", label: "9 à 12", text: "10 cartes de chaque. À remplacer vite, ou à aligner par trois." },
        ],
      },
    ],
    end: "À la fin de la manche, toutes les cartes sont révélées et le plus petit total gagne. L'hôte peut aussi choisir 50 ou 100 points : les manches s'enchaînent, et quand quelqu'un atteint ce total, le plus petit total gagne.",
    tip: "Une carte cachée vaut environ 5 en moyenne : remplace une carte cachée par un petit chiffre dès que tu peux.",
  },
  en: {
    goal: "Finish the round with the lowest grid of cards.",
    steps: [
      {
        icon: "🃏",
        title: "Flip two cards",
        text: "You have 12 hidden cards, in 3 rows of 4. Flip any two. The highest total goes first. In later rounds, whoever closed the previous one does.",
      },
      {
        icon: "👇",
        title: "Take a card",
        text: "On your turn, take the visible discard card, or draw a random one from the deck.",
      },
      {
        icon: "🔁",
        title: "Swap or discard",
        text: "A card from the discard always replaces one of yours. A drawn card can too, or you discard it and flip a hidden card.",
      },
      {
        icon: "✨",
        title: "Clear a column",
        text: "Three identical visible cards in a column disappear. They no longer count.",
      },
      {
        icon: "🏁",
        title: "Close the round",
        text: "Once your whole grid is visible, everyone else gets one last turn. If you aren't alone at the bottom, your score is doubled (unless it is negative).",
      },
    ],
    refs: [
      {
        title: "The 150 cards",
        items: [
          { icon: "🟣", label: "-2", text: "5 cards. The best card in the game." },
          { icon: "🟣", label: "-1", text: "10 cards. Lowers your total." },
          { icon: "⚪", label: "0", text: "15 cards. Costs nothing." },
          { icon: "🟢", label: "1 to 4", text: "10 of each. Worth keeping." },
          { icon: "🟡", label: "5 to 8", text: "10 of each. Replace them if you can." },
          { icon: "🔴", label: "9 to 12", text: "10 of each. Replace them fast, or line up three." },
        ],
      },
    ],
    end: "At the end of the round every card is revealed and the lowest total wins. The host can also set 50 or 100 points: you play more rounds, and once someone reaches that total, the lowest total wins.",
    tip: "A hidden card is worth about 5 on average, so replace a hidden card with a low number whenever you can.",
  },
};

export default rules;
