export const productivityStates = [
  'None',
  'Low',
  'Medium',
  'High',
  'Excellent',
] as const;
export type ProductivityState = (typeof productivityStates)[number];

export interface ProductivityGoal {
  goalKey: string;
  name: string;
  sortOrder: number;
}

export interface ProductivityDayEntry {
  goalKey: string;
  date: string;
  state: ProductivityState;
}

export interface ProductivityGoalRequest {
  name: string;
}
