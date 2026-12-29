import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Trouvez tous les mots de votre équipe avant l'autre, sans toucher l'assassin.",
    steps: [
      { icon: "👥", title: "Formez deux équipes", text: "Il faut un maître-espion et au moins un agent par équipe. Le maître-espion est le seul de son équipe à voir la couleur des 25 mots." },
      { icon: "🗝️", title: "Donne un indice", text: "Le maître-espion donne un seul mot et un chiffre. « Ferme 2 » pour faire trouver VACHE et POULE. Un mot encore caché sur la table est interdit." },
      { icon: "🗳️", title: "Proposez puis retournez", text: "Les agents touchent un mot pour le proposer : toute l'équipe le voit. Celui qui l'a proposé peut ensuite confirmer pour le retourner." },
      { icon: "🎯", title: "Continuez ou arrêtez", text: "Bonne couleur : vous pouvez rejouer, jusqu'à un mot de plus que le chiffre donné. Vous pouvez aussi vous arrêter quand vous voulez." },
      { icon: "🔁", title: "Passez la main", text: "Une erreur ou un arrêt, et c'est à l'autre équipe. Son maître-espion donne un nouvel indice." },
    ],
    refs: [
      {
        title: "Quand un mot est retourné",
        items: [
          { icon: "🟢", label: "Votre couleur", text: "Bien joué, vous pouvez continuer." },
          { icon: "⚪", label: "Neutre", text: "Votre tour s'arrête." },
          { icon: "🔄", label: "L'autre équipe", text: "Le mot compte pour elle et votre tour s'arrête." },
          { icon: "💀", label: "Assassin", text: "Vous perdez tout de suite." },
        ],
      },
      {
        title: "Sur la table",
        items: [
          { icon: "🥇", label: "9 mots", text: "Pour l'équipe qui commence." },
          { icon: "🥈", label: "8 mots", text: "Pour l'autre équipe." },
          { icon: "⚪", label: "7 neutres", text: "Et un seul assassin." },
        ],
      },
      {
        title: "Chiffre spécial",
        items: [
          { icon: "0️⃣", label: "Indice à 0", text: "Aucun de nos mots n'a de lien avec l'indice. Essais illimités." },
        ],
      },
    ],
    end: "La première équipe dont tous les mots sont retournés gagne. Toucher l'assassin donne la victoire à l'autre équipe.",
    tip: "Maître-espion : avant de donner ton indice, vérifie qu'il ne fait pas penser à l'assassin.",
  },
  en: {
    goal: "Find all your team's words before the other team does, without touching the assassin.",
    steps: [
      { icon: "👥", title: "Make two teams", text: "Each team needs one spymaster and at least one operative. The spymaster is the only one on the team who sees the colour of the 25 words." },
      { icon: "🗝️", title: "Give a clue", text: "The spymaster gives one word and a number. \"Farm 2\" to point at COW and HEN. A word still hidden on the table is not allowed." },
      { icon: "🗳️", title: "Propose, then flip", text: "Operatives tap a word to propose it: the whole team sees it. Whoever proposed it can then confirm to flip it." },
      { icon: "🎯", title: "Go on or stop", text: "Right colour: you may guess again, up to one more word than the number given. You can also stop whenever you like." },
      { icon: "🔁", title: "Hand over", text: "After a mistake or a stop, it's the other team's turn. Their spymaster gives a new clue." },
    ],
    refs: [
      {
        title: "When a word is flipped",
        items: [
          { icon: "🟢", label: "Your colour", text: "Well done, you may go on." },
          { icon: "⚪", label: "Neutral", text: "Your turn ends." },
          { icon: "🔄", label: "The other team", text: "It counts for them and your turn ends." },
          { icon: "💀", label: "Assassin", text: "You lose on the spot." },
        ],
      },
      {
        title: "On the table",
        items: [
          { icon: "🥇", label: "9 words", text: "For the team that starts." },
          { icon: "🥈", label: "8 words", text: "For the other team." },
          { icon: "⚪", label: "7 neutral", text: "And a single assassin." },
        ],
      },
      {
        title: "Special number",
        items: [
          { icon: "0️⃣", label: "A clue for 0", text: "None of our words relate to the clue. Unlimited guesses." },
        ],
      },
    ],
    end: "The first team to have all its words flipped wins. Hitting the assassin hands the win to the other team.",
    tip: "Spymaster: before giving your clue, check that it doesn't point at the assassin.",
  },
};

export default rules;
