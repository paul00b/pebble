import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Démasquez l'espion. Si l'espion, c'est toi, devine où vous êtes sans te faire repérer.",
    steps: [
      { icon: "🪪", title: "Regarde ta carte", text: "Tout le monde voit le même lieu et un rôle, sauf un joueur : l'espion. Lui n'a que la liste des lieux possibles." },
      { icon: "🗣️", title: "Posez vos questions", text: "Chacun son tour, à voix haute, à la personne de ton choix. « Tu viens souvent ici ? » Les rôles servent à répondre en jouant un personnage." },
      { icon: "🎭", title: "Reste flou", text: "Trop précis, tu donnes le lieu à l'espion. Trop vague, on te prend pour lui." },
      { icon: "🚨", title: "Lancez le vote", text: "Chacun peut lancer un vote d'urgence, une seule fois. Vous avez 60 secondes pour voter en secret. Il faut plus de la moitié des votes pour accuser. Sinon, la partie reprend où elle en était." },
      { icon: "⏰", title: "Votez à la fin du chrono", text: "Ce vote-là est le dernier et il décide de la partie. Le joueur qui a le plus de votes est accusé." },
      { icon: "🕶️", title: "Tente ta chance", text: "L'espion peut proposer un lieu pendant les questions, mais une seule fois. S'il est démasqué par le vote, il a 40 secondes pour une dernière réponse." },
    ],
    refs: [
      {
        title: "L'espion gagne si",
        items: [
          { icon: "📍", label: "Il trouve le lieu", text: "Pendant les questions ou après avoir été démasqué." },
          { icon: "😇", label: "Un innocent est accusé", text: "Le vote tombe sur quelqu'un d'autre." },
          { icon: "🤝", label: "Le vote final est à égalité", text: "Ou personne ne vote." },
        ],
      },
      {
        title: "Les autres gagnent si",
        items: [
          { icon: "🎯", label: "L'espion est démasqué", text: "Et qu'il rate sa dernière réponse." },
          { icon: "❌", label: "Il se trompe de lieu", text: "En répondant pendant les questions." },
        ],
      },
    ],
    end: "Une partie, c'est une seule manche. Elle s'arrête dès que l'espion répond ou qu'un vote accuse quelqu'un. Sinon, le vote final tranche.",
    tip: "Écoute surtout les réponses trop passe-partout : c'est souvent l'espion.",
  },
  en: {
    goal: "Unmask the spy. If the spy is you, work out where you are without getting caught.",
    steps: [
      { icon: "🪪", title: "Check your card", text: "Everyone sees the same place and a role, except one player: the spy. They only get the list of possible places." },
      { icon: "🗣️", title: "Ask questions", text: "Take turns, out loud, asking whoever you like. \"Do you come here often?\" Roles are there so you can answer in character." },
      { icon: "🎭", title: "Stay vague", text: "Too precise and you hand the place to the spy. Too vague and people will think it's you." },
      { icon: "🚨", title: "Call the vote", text: "Everyone can call one emergency vote. You have 60 seconds to vote in secret. It takes more than half of the votes to accuse someone. Otherwise the game picks up where it stopped." },
      { icon: "⏰", title: "Vote when time runs out", text: "This one is the last and it decides the game. The player with the most votes is accused." },
      { icon: "🕶️", title: "Take your shot", text: "The spy can name a place during the questions, but only once. If the vote unmasks them, they get 40 seconds for one last answer." },
    ],
    refs: [
      {
        title: "The spy wins if",
        items: [
          { icon: "📍", label: "They find the place", text: "During the questions or after being unmasked." },
          { icon: "😇", label: "An innocent is accused", text: "The vote lands on someone else." },
          { icon: "🤝", label: "The final vote is tied", text: "Or nobody votes." },
        ],
      },
      {
        title: "The others win if",
        items: [
          { icon: "🎯", label: "The spy is unmasked", text: "And gets the last answer wrong." },
          { icon: "❌", label: "They name the wrong place", text: "When answering during the questions." },
        ],
      },
    ],
    end: "A game is a single round. It ends as soon as the spy answers or a vote accuses someone. Otherwise the final vote decides.",
    tip: "Listen for answers that would fit anywhere: that is often the spy.",
  },
};

export default rules;
