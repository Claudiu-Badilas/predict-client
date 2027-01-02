export interface ProductivityPatternState {
  id: number;
  patternId: number;
  stateKey: string;
  label: string;
  color: string;
  sortOrder: number;
}

export interface ProductivityPattern {
  id: number;
  patternKey: string;
  name: string;
  sortOrder: number;
  states: ProductivityPatternState[];
}

export interface ProductivityDayEntry {
  patternId: number;
  date: string;
  stateId: number;
  stateKey: string;
  stateLabel: string;
  color: string;
}

export interface ProductivityPatternRequest {
  name: string;
}

export interface ProductivityPatternStateRequest {
  label: string;
  color: string;
}

export interface ProductivityPatternConfigurationRequest {
  name: string;
  states: Array<
    Pick<ProductivityPatternState, 'id' | 'label' | 'color' | 'sortOrder'>
  >;
}
