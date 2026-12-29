import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Quand tu dessines, fais deviner ton mot. Quand un autre dessine, trouve le sien le plus vite possible.",
    steps: [
      { icon: "🎲", title: "Choisis ton mot", text: "À ton tour, tu choisis entre deux mots, dont un facile. Tu as 15 secondes, sinon ton tour passe." },
      { icon: "🎨", title: "Dessine sans écrire", text: "Tu as 80 secondes. Pas de lettres, pas de chiffres, et tu ne dis rien." },
      { icon: "💬", title: "Tape tes idées", text: "Si tu ne dessines pas, propose autant de mots que tu veux. Tout le monde voit les mauvaises réponses, mais pas la bonne." },
      { icon: "💡", title: "Lis les indices", text: "Chaque tiret est une lettre. Si le mot est assez long, des lettres apparaissent à la moitié du temps, puis vers la fin." },
      { icon: "🔁", title: "Passe le crayon", text: "Quand tout le monde a trouvé ou que le temps est fini, le mot s'affiche. Puis c'est au joueur suivant de dessiner." },
    ],
    refs: [
      {
        title: "Points",
        items: [
          { icon: "⚡", label: "Tu trouves", text: "De 100 à 10 points. Plus tu es rapide, plus tu en gagnes : 50 points à la moitié du temps." },
          { icon: "✏️", label: "On trouve ton dessin", text: "20 points pour chaque joueur qui trouve." },
        ],
      },
      {
        title: "Ce qui est accepté",
        items: [
          { icon: "✅", label: "Accents et majuscules", text: "Pas besoin. « elephant » vaut « Éléphant »." },
          { icon: "✅", label: "Article oublié", text: "« chat » et « un chat », c'est pareil." },
          { icon: "✅", label: "Petite faute", text: "Pardonnée sur les mots longs et les expressions." },
        ],
      },
    ],
    end: "La partie finit quand chacun a dessiné autant de fois. Le plus gros score gagne.",
    tip: "Commence par la forme la plus parlante. Les détails, c'est pour après.",
  },
  en: {
    goal: "When you draw, get people to guess your word. When someone else draws, find theirs as fast as you can.",
    steps: [
      { icon: "🎲", title: "Pick your word", text: "On your turn, you choose between two words, one of them easy. You have 15 seconds or your turn is skipped." },
      { icon: "🎨", title: "Draw, don't write", text: "You have 80 seconds. No letters, no numbers, and not a word from you." },
      { icon: "💬", title: "Type your guesses", text: "If you aren't drawing, guess as often as you like. Everyone sees the wrong guesses, but not the right one." },
      { icon: "💡", title: "Read the hints", text: "Each dash is a letter. If the word is long enough, letters appear at half-time and again near the end." },
      { icon: "🔁", title: "Pass the pencil", text: "Once everyone has it or time runs out, the word is shown. Then the next player draws." },
    ],
    refs: [
      {
        title: "Points",
        items: [
          { icon: "⚡", label: "You find it", text: "From 100 down to 10 points. The faster, the better: 50 points at half-time." },
          { icon: "✏️", label: "They find yours", text: "20 points for each player who gets it." },
        ],
      },
      {
        title: "What counts as right",
        items: [
          { icon: "✅", label: "Accents and capitals", text: "Not needed. \"creme brulee\" is fine." },
          { icon: "✅", label: "Missing article", text: "\"cat\" and \"a cat\" are the same." },
          { icon: "✅", label: "Small typo", text: "Forgiven on long words and expressions." },
        ],
      },
    ],
    end: "The game ends once everyone has drawn the same number of times. Highest score wins.",
    tip: "Start with the most telling shape. Details come later.",
  },
};

export default rules;
