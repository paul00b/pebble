import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Pose tes 10 cartes en ramassant le moins de têtes de bœuf possible.",
    steps: [
      { icon: "🤫", title: "Choisis une carte", text: "Tout le monde choisit en secret, en même temps. Tu peux la reprendre tant qu'il manque quelqu'un." },
      { icon: "📥", title: "Regarde où elle va", text: "Les cartes se posent de la plus petite à la plus grande, sur la rangée qui finit juste en dessous. Tu joues 45, les rangées finissent par 12, 30, 42 et 60 : ta carte va après le 42." },
      { icon: "🐂", title: "Évite la 6e place", text: "Une rangée est pleine à 5 cartes. Si la tienne est la 6e, tu ramasses les 5 autres et ta carte recommence la rangée." },
      { icon: "⬇️", title: "Trop petite ? Ramasse", text: "Si ta carte est plus petite que toutes les fins de rangée, tu choisis une rangée et tu la prends. Ta carte la remplace." },
    ],
    refs: [
      {
        title: "Têtes de bœuf par carte",
        items: [
          { icon: "7️⃣", label: "Le 55", text: "7 têtes. La pire carte du jeu." },
          { icon: "5️⃣", label: "11, 22, 33, 44, 66...", text: "5 têtes. Tous les autres multiples de 11." },
          { icon: "3️⃣", label: "10, 20, 30, 40...", text: "3 têtes. Les dizaines." },
          { icon: "2️⃣", label: "5, 15, 25, 35...", text: "2 têtes. Ce qui finit par 5, sauf le 55." },
          { icon: "1️⃣", label: "Toutes les autres", text: "1 tête." },
        ],
      },
      {
        title: "Si quelqu'un traîne",
        items: [
          { icon: "⏱️", label: "Choix d'une carte", text: "Quand la moitié des joueurs a choisi, les autres ont 45 secondes. Après, une carte au hasard est jouée." },
          { icon: "⏱️", label: "Choix d'une rangée", text: "30 secondes. Après, la rangée la moins chère est prise." },
        ],
      },
    ],
    end: "Après 10 tours, les mains sont vides : celui qui a le moins de têtes de bœuf gagne. L'hôte peut aussi choisir 33 ou 66 têtes : les manches s'enchaînent, et quand quelqu'un atteint ce total, le plus petit total gagne.",
    tip: "Une rangée de 5 cartes est un piège. Une rangée courte qui finit juste sous ta carte est un bon endroit.",
  },
  en: {
    goal: "Play your 10 cards while collecting as few bull heads as you can.",
    steps: [
      { icon: "🤫", title: "Pick a card", text: "Everyone picks in secret, at the same time. You can take it back as long as someone is still choosing." },
      { icon: "📥", title: "See where it goes", text: "Cards are placed from lowest to highest, on the row that ends just below them. You play 45 and the rows end in 12, 30, 42 and 60: your card goes after the 42." },
      { icon: "🐂", title: "Avoid sixth place", text: "A row is full at 5 cards. If yours is the 6th, you take the other 5 and your card restarts the row." },
      { icon: "⬇️", title: "Too low? Take one", text: "If your card is lower than the end of every row, you choose a row and take it. Your card replaces it." },
    ],
    refs: [
      {
        title: "Bull heads per card",
        items: [
          { icon: "7️⃣", label: "The 55", text: "7 heads. The worst card in the game." },
          { icon: "5️⃣", label: "11, 22, 33, 44, 66...", text: "5 heads. All other multiples of 11." },
          { icon: "3️⃣", label: "10, 20, 30, 40...", text: "3 heads. The tens." },
          { icon: "2️⃣", label: "5, 15, 25, 35...", text: "2 heads. Anything ending in 5, except 55." },
          { icon: "1️⃣", label: "Everything else", text: "1 head." },
        ],
      },
      {
        title: "If someone is slow",
        items: [
          { icon: "⏱️", label: "Picking a card", text: "Once half the players have picked, the others have 45 seconds. Then a random card is played." },
          { icon: "⏱️", label: "Picking a row", text: "30 seconds. Then the cheapest row is taken." },
        ],
      },
    ],
    end: "After 10 turns hands are empty: whoever has the fewest bull heads wins. The host can also set 33 or 66 heads: you play more rounds, and once someone reaches that total, the lowest total wins.",
    tip: "A row of 5 cards is a trap. A short row ending just below your card is a safe spot.",
  },
};

export default rules;
