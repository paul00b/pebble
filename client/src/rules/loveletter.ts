import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Gagne des manches en restant le dernier en jeu, ou en gardant la plus haute carte.",
    steps: [
      {
        icon: "🤫",
        title: "Cache ta carte",
        text: "Chacun a une seule carte secrète, de 0 à 9. Une carte est mise de côté sans être montrée. À 2 joueurs, trois autres sont écartées face visible.",
      },
      {
        icon: "👇",
        title: "Joue une carte",
        text: "À ton tour, tu pioches automatiquement une deuxième carte. Joue l'une des deux : son effet s'applique tout de suite.",
      },
      {
        icon: "🎯",
        title: "Élimine les autres",
        text: "Devine leur carte avec le Garde, compare avec le Baron, ou fais défausser la Princesse. Un éliminé attend la manche suivante.",
      },
      {
        icon: "❤️",
        title: "Gagne la manche",
        text: "La manche s'arrête quand il reste un seul joueur, ou quand la pioche est vide. Dans ce cas, la plus haute carte gagne. Le gagnant prend un ❤️.",
      },
    ],
    refs: [
      {
        title: "Les 21 cartes",
        items: [
          { icon: "🕵️", label: "0 · Espionne", text: "2 cartes. Si tu es le seul survivant à en avoir joué ou défaussé une, tu gagnes un ❤️ de plus en fin de manche." },
          { icon: "💂", label: "1 · Garde", text: "6 cartes. Choisis un joueur et nomme une carte (sauf Garde). S'il l'a, il est éliminé." },
          { icon: "🙏", label: "2 · Prêtre", text: "2 cartes. Regarde en secret la carte d'un joueur." },
          { icon: "⚖️", label: "3 · Baron", text: "2 cartes. Compare ta carte avec celle d'un joueur. La plus basse est éliminée. Égalité : rien." },
          { icon: "🛡️", label: "4 · Servante", text: "2 cartes. Personne ne peut te viser jusqu'à ton prochain tour." },
          { icon: "🤴", label: "5 · Prince", text: "2 cartes. Un joueur, toi compris, défausse sa carte et repioche." },
          { icon: "📜", label: "6 · Chancelier", text: "2 cartes. Pioche 2 cartes, gardes-en une sur les trois. Les autres vont sous la pioche." },
          { icon: "👑", label: "7 · Roi", text: "1 carte. Échange ta carte avec celle d'un joueur." },
          { icon: "👸", label: "8 · Comtesse", text: "1 carte. Sans effet, mais tu dois la jouer si ton autre carte est le Roi ou le Prince." },
          { icon: "💖", label: "9 · Princesse", text: "1 carte. Si tu la joues ou la défausses, tu es éliminé." },
        ],
      },
      {
        title: "❤️ pour gagner la partie",
        items: [
          { icon: "👥", label: "2 joueurs", text: "6 ❤️" },
          { icon: "👥", label: "3 joueurs", text: "5 ❤️" },
          { icon: "👥", label: "4 joueurs", text: "4 ❤️" },
          { icon: "👥", label: "5 ou 6 joueurs", text: "3 ❤️" },
        ],
      },
    ],
    end: "Le premier à atteindre le nombre de ❤️ demandé gagne la partie. À carte égale en fin de manche, le plus gros total de cartes jouées l'emporte.",
    tip: "Regarde les cartes déjà jouées avant de deviner avec le Garde : tu sauras ce qu'il reste.",
  },
  en: {
    goal: "Win rounds by being the last one in, or by holding the highest card.",
    steps: [
      {
        icon: "🤫",
        title: "Hide your card",
        text: "Everyone has a single secret card, from 0 to 9. One card is set aside unseen. With 2 players, three more are removed face-up.",
      },
      {
        icon: "👇",
        title: "Play a card",
        text: "On your turn you automatically draw a second card. Play one of the two: its effect happens right away.",
      },
      {
        icon: "🎯",
        title: "Knock others out",
        text: "Guess their card with the Guard, compare with the Baron, or force the Princess out. If you're out, you wait for the next round.",
      },
      {
        icon: "❤️",
        title: "Win the round",
        text: "The round stops when one player is left, or when the deck is empty. In that case the highest card wins. The winner takes one ❤️.",
      },
    ],
    refs: [
      {
        title: "The 21 cards",
        items: [
          { icon: "🕵️", label: "0 · Spy", text: "2 cards. If you're the only survivor who played or discarded one, you earn an extra ❤️ at the end of the round." },
          { icon: "💂", label: "1 · Guard", text: "6 cards. Pick a player and name a card (not Guard). If they have it, they're out." },
          { icon: "🙏", label: "2 · Priest", text: "2 cards. Secretly look at a player's card." },
          { icon: "⚖️", label: "3 · Baron", text: "2 cards. Compare your card with a player's. The lower one is out. A tie does nothing." },
          { icon: "🛡️", label: "4 · Handmaid", text: "2 cards. Nobody can target you until your next turn." },
          { icon: "🤴", label: "5 · Prince", text: "2 cards. A player, even you, discards their card and draws a new one." },
          { icon: "📜", label: "6 · Chancellor", text: "2 cards. Draw 2 cards and keep one of the three. The others go under the deck." },
          { icon: "👑", label: "7 · King", text: "1 card. Trade your card with a player's." },
          { icon: "👸", label: "8 · Countess", text: "1 card. No effect, but you must play her if your other card is the King or the Prince." },
          { icon: "💖", label: "9 · Princess", text: "1 card. If you play or discard her, you're out." },
        ],
      },
      {
        title: "❤️ needed to win",
        items: [
          { icon: "👥", label: "2 players", text: "6 ❤️" },
          { icon: "👥", label: "3 players", text: "5 ❤️" },
          { icon: "👥", label: "4 players", text: "4 ❤️" },
          { icon: "👥", label: "5 or 6 players", text: "3 ❤️" },
        ],
      },
    ],
    end: "The first player to reach the required number of ❤️ wins the game. If the highest cards tie at the end of a round, the bigger total of played cards wins it.",
    tip: "Check the cards already played before guessing with the Guard: they tell you what's left.",
  },
};

export default rules;
