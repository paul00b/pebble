// Curated location bank for Spyfall. Every player (spy included) sees the full
// list of location names - it's the spy's guess menu and the crew's bluffing
// space. Each location carries enough roles to cover a full 10-player room
// (roles repeat if a location ever runs short).

import type { Language } from "../../../shared/src/games.js";

export interface SpyfallLocation {
  name: string;
  roles: string[];
}

const FR: SpyfallLocation[] = [
  {
    name: "Station spatiale",
    roles: ["Commandant", "Ingénieur de bord", "Scientifique", "Touriste spatial", "Médecin", "Pilote de navette", "Spécialiste radio", "Astronaute stagiaire", "Roboticien"],
  },
  {
    name: "Sous-marin",
    roles: ["Capitaine", "Officier sonar", "Mécanicien", "Cuisinier de bord", "Torpilleur", "Médecin de bord", "Navigateur", "Matelot", "Officier radio"],
  },
  {
    name: "Plage tropicale",
    roles: ["Maître-nageur", "Vendeur de glaces", "Touriste brûlé par le soleil", "Prof de surf", "Photographe", "Joueur de beach-volley", "Masseur", "Enfant qui fait des châteaux", "DJ du bar de plage"],
  },
  {
    name: "Casino",
    roles: ["Croupier", "Agent de sécurité", "Joueur compulsif", "Chanteuse de cabaret", "Barman", "Millionnaire", "Tricheur professionnel", "Serveuse", "Directeur du casino"],
  },
  {
    name: "Hôpital",
    roles: ["Chirurgien", "Infirmière", "Patient", "Interne épuisé", "Anesthésiste", "Brancardier", "Visiteur inquiet", "Pharmacien", "Réceptionniste"],
  },
  {
    name: "École primaire",
    roles: ["Maîtresse", "Élève turbulent", "Directeur", "Cantinier", "Surveillant de récré", "Parent d'élève", "Infirmière scolaire", "Concierge", "Prof de sport"],
  },
  {
    name: "Train de nuit",
    roles: ["Contrôleur", "Conducteur", "Voyageur insomniaque", "Voleur de bagages", "Serveur du wagon-bar", "Touriste perdu", "Homme d'affaires", "Routard", "Mécanicien"],
  },
  {
    name: "Restaurant gastronomique",
    roles: ["Chef étoilé", "Sommelier", "Serveur", "Critique gastronomique", "Plongeur", "Client en rendez-vous galant", "Maître d'hôtel", "Pâtissier", "Commis de cuisine"],
  },
  {
    name: "Bateau de croisière",
    roles: ["Capitaine", "Animateur", "Passager malade", "Femme de chambre", "Chef cuisinier", "Retraité en voyage", "Musicien du bord", "Officier de pont", "Maître-nageur de la piscine"],
  },
  {
    name: "Cirque",
    roles: ["Clown", "Dompteur", "Trapéziste", "Monsieur Loyal", "Jongleur", "Magicien", "Vendeur de pop-corn", "Acrobate", "Lanceur de couteaux"],
  },
  {
    name: "Banque",
    roles: ["Guichetier", "Directeur d'agence", "Agent de sécurité", "Client pressé", "Conseiller financier", "Braqueur déguisé", "Convoyeur de fonds", "Stagiaire", "Auditeur"],
  },
  {
    name: "Base polaire",
    roles: ["Climatologue", "Chef d'expédition", "Cuisinier", "Mécanicien de motoneige", "Biologiste", "Médecin", "Opérateur radio", "Glaciologue", "Photographe animalier"],
  },
  {
    name: "Château médiéval",
    roles: ["Roi", "Reine", "Chevalier", "Bouffon", "Cuisinier", "Garde", "Sorcier de la cour", "Servante", "Ménestrel"],
  },
  {
    name: "Cinéma",
    roles: ["Projectionniste", "Caissier", "Vendeur de pop-corn", "Spectateur bavard", "Critique de film", "Ouvreuse", "Couple au dernier rang", "Agent d'entretien", "Gérant"],
  },
  {
    name: "Station de ski",
    roles: ["Moniteur de ski", "Perchman", "Skieur débutant", "Pisteur-secouriste", "Vendeur de forfaits", "Barman d'altitude", "Snowboardeur", "Dameur", "Touriste frileux"],
  },
  {
    name: "Supermarché",
    roles: ["Caissier", "Chef de rayon", "Client du dimanche", "Vigile", "Boucher", "Démonstratrice", "Livreur", "Étudiant en job d'été", "Directeur du magasin"],
  },
  {
    name: "Avion de ligne",
    roles: ["Pilote", "Copilote", "Hôtesse de l'air", "Passager anxieux", "Bébé qui pleure (et son parent)", "Steward", "Passager de première classe", "Air marshal", "Touriste"],
  },
  {
    name: "Salle de sport",
    roles: ["Coach personnel", "Bodybuilder", "Débutant motivé", "Prof de yoga", "Réceptionniste", "Influenceur fitness", "Agent d'entretien", "Kiné", "Habitué du sauna"],
  },
  {
    name: "Plateau de télévision",
    roles: ["Présentateur", "Cadreur", "Maquilleuse", "Invité célèbre", "Régisseur", "Ingénieur du son", "Spectateur du public", "Producteur", "Stagiaire"],
  },
  {
    name: "Marché de Noël",
    roles: ["Vendeur de vin chaud", "Père Noël", "Artisan", "Touriste", "Chanteur de chorale", "Agent de sécurité", "Enfant émerveillé", "Vendeur de crêpes", "Photographe"],
  },
  {
    name: "Boîte de nuit",
    roles: ["DJ", "Videur", "Barman", "Fêtard qui a trop bu", "Dame du vestiaire", "Danseur solitaire", "Copine qui veut rentrer", "VIP du carré privé", "Patron de la boîte"],
  },
  {
    name: "Kebab à 3 h du matin",
    roles: ["Cuisinier", "Étudiant affamé", "Livreur à scooter", "Chauffeur de taxi en pause", "Fêtard sans argent", "Habitué qui raconte sa vie", "Couple qui se dispute", "Caissier", "Végétarien coincé"],
  },
  {
    name: "Mariage",
    roles: ["Marié", "Mariée", "Témoin stressé", "Tonton bourré", "Belle-mère", "Traiteur", "Photographe", "Ex invité par erreur", "DJ"],
  },
  {
    name: "Festival de musique",
    roles: ["Chanteur", "Ingénieur du son", "Festivalier couvert de boue", "Vendeur de bière", "Secouriste", "Agent de sécurité", "Bénévole", "Groupie", "Campeur sans tente"],
  },
  {
    name: "Open space de start-up",
    roles: ["PDG en baskets", "Stagiaire", "Développeur", "Commercial au téléphone", "Responsable du bonheur", "Investisseur en visite", "Freelance", "Livreur de sushis", "Celui qui part à 17 h"],
  },
  {
    name: "Camping",
    roles: ["Gérant du camping", "Animateur du club enfants", "Campeur bruyant", "Joueur de pétanque", "Touriste néerlandais", "Maître-nageur", "Ado qui s'ennuie", "Vendeur de glaces", "Campeur sans sardines"],
  },
  {
    name: "Commissariat",
    roles: ["Commissaire", "Inspecteur", "Suspect", "Avocat", "Témoin", "Victime d'un vol de vélo", "Agent d'accueil", "Médecin légiste", "Journaliste"],
  },
  {
    name: "Parc d'attractions",
    roles: ["Opérateur de manège", "Mascotte", "Enfant perdu", "Parent épuisé", "Visiteur malade", "Vendeur de barbe à papa", "Photographe du grand huit", "Technicien", "Fan de sensations fortes"],
  },
  {
    name: "Salon de coiffure",
    roles: ["Coiffeur", "Apprenti", "Client bavard", "Cliente en pleine couleur", "Barbier", "Mannequin", "Livreur de shampoing", "Gérant", "Client qui regrette sa coupe"],
  },
  {
    name: "Bateau pirate",
    roles: ["Capitaine", "Second", "Perroquet", "Mousse", "Prisonnier", "Canonnier", "Cuisinier", "Navigateur", "Moussaillon qui a le mal de mer"],
  },
];

const EN: SpyfallLocation[] = [
  {
    name: "Space station",
    roles: ["Commander", "Flight engineer", "Scientist", "Space tourist", "Doctor", "Shuttle pilot", "Radio specialist", "Trainee astronaut", "Robotics expert"],
  },
  {
    name: "Submarine",
    roles: ["Captain", "Sonar officer", "Mechanic", "Ship's cook", "Torpedo operator", "Medic", "Navigator", "Sailor", "Radio officer"],
  },
  {
    name: "Tropical beach",
    roles: ["Lifeguard", "Ice cream seller", "Sunburnt tourist", "Surf instructor", "Photographer", "Beach volleyball player", "Masseur", "Kid building sandcastles", "Beach bar DJ"],
  },
  {
    name: "Casino",
    roles: ["Dealer", "Security guard", "Compulsive gambler", "Cabaret singer", "Bartender", "Millionaire", "Professional cheat", "Waitress", "Casino manager"],
  },
  {
    name: "Hospital",
    roles: ["Surgeon", "Nurse", "Patient", "Exhausted intern", "Anesthesiologist", "Orderly", "Worried visitor", "Pharmacist", "Receptionist"],
  },
  {
    name: "Elementary school",
    roles: ["Teacher", "Unruly pupil", "Principal", "Lunch lady", "Playground monitor", "Parent", "School nurse", "Janitor", "PE teacher"],
  },
  {
    name: "Night train",
    roles: ["Ticket inspector", "Driver", "Sleepless traveler", "Luggage thief", "Bar-car waiter", "Lost tourist", "Businessman", "Backpacker", "Mechanic"],
  },
  {
    name: "Fancy restaurant",
    roles: ["Star chef", "Sommelier", "Waiter", "Food critic", "Dishwasher", "Customer on a date", "Head waiter", "Pastry chef", "Kitchen apprentice"],
  },
  {
    name: "Cruise ship",
    roles: ["Captain", "Entertainer", "Seasick passenger", "Housekeeper", "Head cook", "Retired traveler", "Ship musician", "Deck officer", "Pool lifeguard"],
  },
  {
    name: "Circus",
    roles: ["Clown", "Lion tamer", "Trapeze artist", "Ringmaster", "Juggler", "Magician", "Popcorn seller", "Acrobat", "Knife thrower"],
  },
  {
    name: "Bank",
    roles: ["Teller", "Branch manager", "Security guard", "Customer in a hurry", "Financial advisor", "Robber in disguise", "Armored truck driver", "Intern", "Auditor"],
  },
  {
    name: "Polar station",
    roles: ["Climatologist", "Expedition leader", "Cook", "Snowmobile mechanic", "Biologist", "Doctor", "Radio operator", "Glaciologist", "Wildlife photographer"],
  },
  {
    name: "Medieval castle",
    roles: ["King", "Queen", "Knight", "Jester", "Cook", "Guard", "Court wizard", "Maid", "Minstrel"],
  },
  {
    name: "Movie theater",
    roles: ["Projectionist", "Cashier", "Popcorn seller", "Chatty moviegoer", "Film critic", "Usher", "Couple in the back row", "Cleaner", "Manager"],
  },
  {
    name: "Ski resort",
    roles: ["Ski instructor", "Lift operator", "Beginner skier", "Ski patroller", "Ticket seller", "Mountain bartender", "Snowboarder", "Groomer driver", "Freezing tourist"],
  },
  {
    name: "Supermarket",
    roles: ["Cashier", "Aisle manager", "Sunday shopper", "Security guard", "Butcher", "Free-sample demonstrator", "Delivery driver", "Student on a summer job", "Store manager"],
  },
  {
    name: "Passenger plane",
    roles: ["Pilot", "Co-pilot", "Flight attendant", "Nervous passenger", "Crying baby (and parent)", "Steward", "First-class passenger", "Air marshal", "Tourist"],
  },
  {
    name: "Gym",
    roles: ["Personal trainer", "Bodybuilder", "Motivated beginner", "Yoga teacher", "Receptionist", "Fitness influencer", "Cleaner", "Physiotherapist", "Sauna regular"],
  },
  {
    name: "TV studio",
    roles: ["Host", "Camera operator", "Makeup artist", "Celebrity guest", "Stage manager", "Sound engineer", "Audience member", "Producer", "Intern"],
  },
  {
    name: "Christmas market",
    roles: ["Mulled-wine seller", "Santa Claus", "Craftsman", "Tourist", "Choir singer", "Security guard", "Amazed kid", "Crêpe seller", "Photographer"],
  },
  {
    name: "Nightclub",
    roles: ["DJ", "Bouncer", "Bartender", "Drunk party-goer", "Cloakroom attendant", "Lonely dancer", "Friend who wants to go home", "VIP", "Club owner"],
  },
  {
    name: "Kebab shop at 3 a.m.",
    roles: ["Cook", "Starving student", "Delivery rider", "Taxi driver on a break", "Party-goer with no cash", "Regular telling their life story", "Arguing couple", "Cashier", "Trapped vegetarian"],
  },
  {
    name: "Wedding",
    roles: ["Groom", "Bride", "Stressed best man", "Drunk uncle", "Mother-in-law", "Caterer", "Photographer", "Ex invited by mistake", "DJ"],
  },
  {
    name: "Music festival",
    roles: ["Singer", "Sound engineer", "Muddy festival-goer", "Beer seller", "First-aider", "Security guard", "Volunteer", "Groupie", "Camper without a tent"],
  },
  {
    name: "Start-up office",
    roles: ["CEO in sneakers", "Intern", "Developer", "Salesperson on the phone", "Happiness manager", "Visiting investor", "Freelancer", "Sushi delivery rider", "The one who leaves at 5"],
  },
  {
    name: "Campsite",
    roles: ["Campsite manager", "Kids' club entertainer", "Noisy camper", "Barbecue master", "Dutch tourist", "Lifeguard", "Bored teenager", "Ice cream seller", "Camper who forgot the pegs"],
  },
  {
    name: "Police station",
    roles: ["Police chief", "Detective", "Suspect", "Lawyer", "Witness", "Stolen-bike victim", "Desk officer", "Forensic doctor", "Journalist"],
  },
  {
    name: "Theme park",
    roles: ["Ride operator", "Mascot", "Lost child", "Exhausted parent", "Queasy visitor", "Candyfloss seller", "Roller coaster photographer", "Technician", "Thrill seeker"],
  },
  {
    name: "Hair salon",
    roles: ["Hairdresser", "Apprentice", "Chatty customer", "Customer mid-dye", "Barber", "Model", "Shampoo delivery person", "Manager", "Customer who regrets the haircut"],
  },
  {
    name: "Pirate ship",
    roles: ["Captain", "First mate", "Parrot", "Cabin boy", "Prisoner", "Gunner", "Cook", "Navigator", "Seasick sailor"],
  },
];

const BANKS: Record<Language, SpyfallLocation[]> = { fr: FR, en: EN };

/** All location names for a language (the public list everyone sees). */
export function locationNames(language: Language): string[] {
  return BANKS[language].map((l) => l.name);
}

/** Pick a random location for a round. */
export function pickLocation(language: Language): SpyfallLocation {
  const bank = BANKS[language];
  return bank[Math.floor(Math.random() * bank.length)];
}

/** The raw banks, for content checks in tests. */
export const spyfallBank = (language: Language): readonly SpyfallLocation[] => BANKS[language];
