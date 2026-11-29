export type OccasionCategory = "national" | "celebrations" | "faith" | "family" | "workplace";

/** How an occasion's date is worked out each year. */
export type OccasionRule =
  | { type: "fixed"; month: number; day: number }
  /** nth weekday of a month (weekday 0 = Sunday; nth -1 = the last one). offsetDays shifts the result, e.g. Black Friday. */
  | { type: "nth-weekday"; month: number; weekday: number; nth: number; offsetDays?: number }
  /** Days from Easter Sunday (Western), e.g. -2 for Good Friday, -21 for Mothering Sunday. Worked out exactly each year. */
  | { type: "easter"; offsetDays: number }
  /**
   * Moves each year (Islamic dates follow the moon). A confirmed date is the Federal Government declaration;
   * an estimated date shows as "to be confirmed" until then; otherwise the rough month and day are used.
   */
  | {
      type: "moveable";
      estimate: { month: number; day: number };
      confirmed: Record<number, string>;
      estimated?: Record<number, string>;
    }
  /** No single date, e.g. work anniversaries. */
  | { type: "anytime" };

export interface ShopLink {
  occasion?: string;
  recipient?: string;
  type?: string;
}

export interface Occasion {
  slug: string;
  name: string;
  rule: OccasionRule;
  category: OccasionCategory;
  line: string;
  note: string;
  orderByOffsetDays: number;
  shop: ShopLink;
  moveable: boolean;
  /** A Federal Government of Nigeria public holiday. Always shown on the calendar. */
  publicHoliday?: boolean;
}

/** An occasion placed on a specific date for display. */
export interface OccasionInstance {
  occasion: Occasion;
  /** ISO yyyy-mm-dd; estimated when tbc is true. Null for anytime occasions. */
  date: string | null;
  tbc: boolean;
  orderBy: string | null;
}

/* Generic shapes shared with the future mobile app. */
export type Relationship =
  "Partner" | "Parent" | "Sibling" | "Child" | "Friend" | "Colleague" | "Client" | "Other";
export type PersonalDateType = "birthday" | "anniversary" | "custom";
export type ReminderChannel = "email" | "whatsapp" | "sms";

export interface PersonalDate {
  id: string;
  personId: string;
  type: PersonalDateType;
  label: string;
  day: number;
  month: number;
  year?: number;
  /** Reminder lead times for this date (days before). Falls back to the person's reminder when missing. */
  daysBefore?: number[];
}

/** An occasion a customer added for themselves (e.g. "Bicycle Day"). Private to their account. */
export interface CustomMoment {
  id: string;
  name: string;
  month: number;
  day: number;
}

export interface Reminder {
  daysBefore: number[];
  channels: ReminderChannel[];
}

export interface PersonNotes {
  likes: string;
  dislikes: string;
  sizes: string;
  noAlcohol: boolean;
  budget: number;
}

export interface Person {
  id: string;
  name: string;
  relationship: Relationship;
  photo?: string;
  /** Illustrated avatar id (a1 to a12), used when there is no photo. */
  avatar?: string;
  dates: PersonalDate[];
  notes: PersonNotes;
  reminder: Reminder;
  createdAt: string;
}

export interface ScheduledGift {
  id: string;
  personId: string;
  productId: string;
  deliveryDate: string;
  status: "scheduled" | "sent";
  occasionLabel: string;
}
