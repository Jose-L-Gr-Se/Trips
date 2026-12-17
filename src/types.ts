export type ActivityCategory =
  | 'turismo'
  | 'restaurantes'
  | 'transporte'
  | 'alojamiento'
  | 'actividades'
  | 'descanso';

export type BookingCategory =
  | 'hotel'
  | 'restaurante'
  | 'vuelo'
  | 'tren'
  | 'entrada'
  | 'actividad'
  | 'otro_transporte';

export type BookingStatus = 'pendiente' | 'confirmada' | 'cancelada';

export type PlaceCategory =
  | 'restaurante'
  | 'cafeteria'
  | 'monumento'
  | 'mirador'
  | 'museo'
  | 'tienda'
  | 'otro';

export type DietaryTag =
  | 'vegano'
  | 'vegetariano'
  | 'sin_gluten'
  | 'sin_lactosa'
  | 'local'
  | 'especialidad';

export type ExpenseCategory =
  | 'alojamiento'
  | 'transporte'
  | 'comida'
  | 'actividades'
  | 'entradas'
  | 'otros';

export type TravelPace = 'relajado' | 'equilibrado' | 'intenso';

export type TripTimeStatus = 'actual' | 'futuro' | 'pasado';

export interface HouseholdInfo {
  id: string;
  name: string;
  ownerUid: string;
  ownerEmail: string;
  partnerUid: string | null;
  partnerEmail: string | null;
}

export interface UserProfile {
  id: string;
  household_id: string;
  email?: string;
  name: string;
  role?: 'owner' | 'partner';
  created_at: string;
}

export interface Preferences {
  household_id: string;
  dietary_preferences: DietaryTag[];
  default_budget: number;
  travel_interests: string[];
  travel_pace: TravelPace;
  accommodation_preferences: string;
  transport_preferences: string;
  updated_at: string;
}

export interface Trip {
  id: string;
  household_id: string;
  name: string;
  destination: string;
  start_date: string;
  end_date: string;
  travelers_count: number;
  budget: number;
  accommodation_name: string;
  accommodation_address: string;
  accommodation_lat: number | null;
  accommodation_lng: number | null;
  transport_mode: string;
  description: string;
  notes: string;
  cover_image: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  trip_id: string;
  household_id: string;
  title: string;
  description: string;
  date: string;
  start_time: string;
  duration_minutes: number;
  address: string;
  lat: number | null;
  lng: number | null;
  price: number;
  category: ActivityCategory;
  external_url: string;
  notes: string;
  completed: boolean;
  created_at: string;
}

export interface Booking {
  id: string;
  trip_id: string;
  household_id: string;
  name: string;
  provider: string;
  category: BookingCategory;
  date: string;
  time: string;
  address: string;
  price: number;
  booking_code: string;
  external_url: string;
  notes: string;
  status: BookingStatus;
  attachment_url: string;
  attachment_name: string;
  created_at: string;
}

export interface Place {
  id: string;
  trip_id: string | null;
  household_id: string;
  name: string;
  photo_url: string;
  address: string;
  lat: number | null;
  lng: number | null;
  category: PlaceCategory;
  approx_price: number;
  rating: number;
  opening_hours: string;
  cuisine_type: string;
  dietary_tags: DietaryTag[];
  website_url: string;
  booking_url: string;
  notes: string;
  is_demo: boolean;
  created_at: string;
}

export interface Expense {
  id: string;
  trip_id: string;
  household_id: string;
  title: string;
  category: ExpenseCategory;
  planned_amount: number;
  actual_amount: number;
  paid: boolean;
  date: string;
  notes: string;
  created_at: string;
}

export interface TaskItem {
  id: string;
  trip_id: string;
  household_id: string;
  title: string;
  due_date: string;
  completed: boolean;
  category: string;
  created_at: string;
}

export interface WorkspaceSnapshot {
  user: UserProfile;
  household: HouseholdInfo;
  isOwner: boolean;
  members: UserProfile[];
  preferences: Preferences;
  trips: Trip[];
  activities: Activity[];
  bookings: Booking[];
  places: Place[];
  expenses: Expense[];
  tasks: TaskItem[];
  backendMode: 'firebase';
}

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  turismo: 'Turismo',
  restaurantes: 'Restaurantes',
  transporte: 'Transporte',
  alojamiento: 'Alojamiento',
  actividades: 'Actividades',
  descanso: 'Descanso',
};

export const BOOKING_CATEGORY_LABELS: Record<BookingCategory, string> = {
  hotel: 'Hotel',
  restaurante: 'Restaurante',
  vuelo: 'Vuelo',
  tren: 'Tren',
  entrada: 'Entradas',
  actividad: 'Actividad',
  otro_transporte: 'Otro transporte',
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  cancelada: 'Cancelada',
};

export const PLACE_CATEGORY_LABELS: Record<PlaceCategory, string> = {
  restaurante: 'Restaurante',
  cafeteria: 'Cafetería',
  monumento: 'Monumento',
  mirador: 'Mirador',
  museo: 'Museo',
  tienda: 'Tienda',
  otro: 'Otro lugar',
};

export const DIETARY_TAG_LABELS: Record<DietaryTag, string> = {
  vegano: 'Vegano',
  vegetariano: 'Vegetariano',
  sin_gluten: 'Sin gluten',
  sin_lactosa: 'Sin lactosa',
  local: 'Cocina local',
  especialidad: 'Café de especialidad',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  alojamiento: 'Alojamiento',
  transporte: 'Transporte',
  comida: 'Comida',
  actividades: 'Actividades',
  entradas: 'Entradas',
  otros: 'Otros',
};

export const TRAVEL_PACE_LABELS: Record<TravelPace, { label: string; description: string; maxActivities: number; maxMinutes: number }> = {
  relajado: {
    label: 'Relajado',
    description: 'Mañanas tranquilas, sin prisas y margen para improvisar (aviso desde 5 actividades o 6 h).',
    maxActivities: 4,
    maxMinutes: 360,
  },
  equilibrado: {
    label: 'Equilibrado',
    description: 'Combina visitas clave con pausas para comer y pasear (aviso desde 7 actividades o 9 h).',
    maxActivities: 6,
    maxMinutes: 540,
  },
  intenso: {
    label: 'Intenso',
    description: 'Aprovechar cada jornada al máximo de principio a fin (aviso desde 9 actividades o 11 h).',
    maxActivities: 8,
    maxMinutes: 660,
  },
};

export const TRAVEL_INTEREST_OPTIONS = [
  'Arquitectura',
  'Gastronomía',
  'Museos y arte',
  'Naturaleza',
  'Fotografía',
  'Mercados locales',
  'Senderismo',
  'Playas tranquilas',
  'Cafeterías',
  'Diseño y cerámica',
];

export const CURATED_COVERS = [
  {
    label: 'Kioto · Mañana tranquila',
    url: '/src/assets/images/trip_kyoto_morning_1797506368718.jpg',
  },
  {
    label: 'Toscana · Olivos y cipreses',
    url: '/src/assets/images/trip_tuscany_olive_1797506369185.jpg',
  },
  {
    label: 'Lisboa · Luz sobre el Tajo',
    url: '/src/assets/images/trip_lisbon_light_1797506368847.jpg',
  },
  {
    label: 'Mesa en Kioto',
    url: '/src/assets/images/place_kyoto_dining_1797506370131.jpg',
  },
  {
    label: 'Patio en la Toscana',
    url: '/src/assets/images/place_tuscany_table_1797506368835.jpg',
  },
  {
    label: 'Cafetería en Lisboa',
    url: '/src/assets/images/place_lisbon_cafe_1797506368887.jpg',
  },
];
