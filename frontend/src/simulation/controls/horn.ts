/**
 * Horn (警音器) input shared by the keyboard (hold U), the touch button and a steering-wheel button.
 * Cars sound a two-tone horn, motorbikes a lighter one, and a bicycle rings its bell.
 */
export const HORN = { key: false, touch: false, wheel: false };

export const hornHeld = (): boolean => HORN.key || HORN.touch || HORN.wheel;
