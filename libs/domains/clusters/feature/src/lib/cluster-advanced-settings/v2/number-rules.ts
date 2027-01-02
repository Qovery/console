export interface DisplayUnit {
  unit: string
  storedPerShown: number
}

// The API stores these in a smaller unit than people think in: the field types and shows the display unit.
export const DISPLAY_UNITS: Readonly<Record<string, DisplayUnit>> = {
  'registry.image_retention_time': { unit: 'days', storedPerShown: 86400 },
}
