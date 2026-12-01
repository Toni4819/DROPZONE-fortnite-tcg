export interface BoosterDefinition {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  cards: number;
  price: number;
  accent: string;
  icon: string;
  categories?: string[];
  oddsKey: string;
  tag: string;
}

export const BOOSTERS: BoosterDefinition[] = [
  { id: 'classic', name: 'Drop standard', subtitle: 'Le début de ta collection', description: 'Un assortiment de cosmétiques Fortnite, avec une chance de tomber sur une carte brillante.', cards: 5, price: 100, accent: '#5e9cff', icon: '✦', oddsKey: 'classic', tag: 'POPULAIRE' },
  { id: 'rare', name: 'Drop premium', subtitle: 'Plus de chances, plus de prestige', description: 'Un booster optimisé pour trouver des cartes rares et épiques.', cards: 5, price: 220, accent: '#b67aff', icon: '✧', oddsKey: 'rare', tag: 'BONNE VALEUR' },
  { id: 'legendary', name: 'Drop légendaire', subtitle: 'Le haut du panier', description: 'Un tirage orienté vers les raretés élevées.', cards: 5, price: 450, accent: '#ffb34e', icon: '♛', oddsKey: 'legendary', tag: 'CHANCES BOOSTÉES' },
  { id: 'lego', name: 'Drop LEGO', subtitle: 'Construis ta vitrine', description: 'Cosmétiques et contenus associés à l’univers LEGO Fortnite.', cards: 5, price: 160, accent: '#68d7a1', icon: '▦', oddsKey: 'lego', categories: ['lego', 'lego kit'], tag: 'THÉMATIQUE' },
  { id: 'music', name: 'Drop Festival', subtitle: 'À toi la scène', description: 'Musiques, pistes et instruments compatibles avec Fortnite Festival.', cards: 5, price: 160, accent: '#f17bcb', icon: '♫', oddsKey: 'music', categories: ['music', 'instrument', 'track'], tag: 'THÉMATIQUE' },
  { id: 'vehicles', name: 'Drop mécanique', subtitle: 'Passe la seconde', description: 'Véhicules, carrosseries et cosmétiques automobiles.', cards: 5, price: 160, accent: '#69c5df', icon: '◈', oddsKey: 'vehicles', categories: ['car', 'vehicle'], tag: 'THÉMATIQUE' },
  { id: 'ultimate', name: 'Drop ultime', subtitle: 'Le grand frisson', description: 'Le meilleur booster de la série, avec 7 cartes par ouverture.', cards: 7, price: 700, accent: '#f5d875', icon: '✹', oddsKey: 'ultimate', tag: 'PRESTIGE' },
];
